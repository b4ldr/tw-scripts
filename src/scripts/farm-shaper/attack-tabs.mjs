// Opens one tab per attack and fills each from this (opener) tab. The game is one origin, so the
// opener can reach into each tab it opened: it fills the troops when the rally point loads and picks
// the catapult target when the confirmation page appears. The player presses Enter in each tab to
// confirm and again to send. Nothing is filled again after that, so a tab never prepares two attacks.
// The watcher only works while the opener tab stays open.
import { buildingName } from '../../shared/buildings.mjs';
import { catapultTargetSelect, fillUnits, selectCatapultTarget } from './rally-point.mjs';

export const TABS_PER_BATCH = 20;
const TAB_NAME_PREFIX = 'farmshaper';

// Each tab is named after its attack. window.name survives page loads, so a tab can always tell
// which attack it holds, even if the script is run in it by hand.
export function attackTabName(targetId, index) {
  return `${TAB_NAME_PREFIX}_${targetId}_${index}`;
}

export function parseAttackTabName(name) {
  const match = String(name ?? '').match(new RegExp(`^${TAB_NAME_PREFIX}_(\\d+)_(\\d+)$`));
  return match ? { targetId: match[1], index: Number(match[2]) } : null;
}

export function batchRanges(count, size = TABS_PER_BATCH) {
  const ranges = [];
  for (let start = 0; start < count; start += size) ranges.push({ start, end: Math.min(start + size, count) });
  return ranges;
}

function readDocument(tab) {
  try {
    if (tab.closed) return { closed: true };
    const document = tab.document;
    if (!document || document.readyState === 'loading') return { document: null };
    return { document };
  } catch {
    return { document: null };
  }
}

// Focus survives switching tabs, so pressing Enter in the tab submits the right form.
function focusFirstFilled(document, units) {
  const unit = Object.keys(units).find((name) => document.getElementById(`unit_input_${name}`));
  try { document.getElementById(`unit_input_${unit}`)?.focus(); } catch { /* focus is best effort */ }
}

function focusSubmit(document) {
  const form = catapultTargetSelect(document)?.form ?? document;
  const button = document.getElementById('troop_confirm_submit') ?? document.getElementById('troop_confirm_go') ?? form.querySelector('button[type="submit"], input[type="submit"]');
  try { button?.focus(); } catch { /* focus is best effort */ }
}

function errorText(document) {
  return document.querySelector('.error_box, .error')?.textContent.trim() || null;
}

const TITLE_PREFIX = /^\d+\/\d+ [^·]+?(?: · |$)/;

// Shows the attack in the tab's title ("3/13 Barracks · ..."), so the tab bar says what each tab hits.
export function labelAttackTab(document, plan, index) {
  const wave = plan.waves[index];
  const label = `${index + 1}/${plan.waves.length} ${wave.target ? buildingName(wave.target) : 'Rams'}`;
  const original = String(document.title ?? '').replace(TITLE_PREFIX, '').trim();
  document.title = original ? `${label} · ${original}` : label;
}

// Rally point: enter the attack's troops and put the cursor in the form.
export function fillAttack(document, plan, index) {
  const wave = plan.waves[index];
  const result = fillUnits(document, wave.units);
  focusFirstFilled(document, wave.units);
  labelAttackTab(document, plan, index);
  return result;
}

// Confirmation (a new page or a popup on the rally point): check the village, select the catapult
// target, focus Send and record the attack as prepared.
export function prepareConfirmation(document, plan, index, store) {
  const wave = plan.waves[index];
  const form = catapultTargetSelect(document)?.form ?? document;
  const anchors = [...form.querySelectorAll('.village_anchor[data-id]')];
  if (anchors.length > 0 && !anchors.some((anchor) => anchor.getAttribute('data-id') === String(plan.target.id))) {
    throw new Error(`This attack is not going to ${plan.target.name} (${plan.target.coord}). The catapult target was not set.`);
  }
  if (wave.target) selectCatapultTarget(document, wave.target);
  focusSubmit(document);
  labelAttackTab(document, plan, index);
  store.markPrepared(plan.target.id, index);
}

// open(url, name) opens a tab (window.open). onUpdate(index, state) reports progress for the UI.
export function createAttackTabs({ plan, store, getRallyPointUrl, open, onUpdate = () => {}, setInterval = globalThis.setInterval, clearInterval = globalThis.clearInterval, intervalMs = 400 }) {
  const tabs = new Map();
  let timer = null;

  function update(index, entry, phase, message = '') {
    entry.phase = phase;
    onUpdate(index, { phase, message });
  }

  // Returns false once the tab needs no more watching.
  function check(index, entry) {
    const { closed, document } = readDocument(entry.tab);
    if (closed) {
      if (!['sent', 'error'].includes(entry.phase)) update(index, entry, 'closed');
      return false;
    }
    if (!document) return true;
    const newPage = document !== entry.document;
    const select = catapultTargetSelect(document);

    // The confirmation can be a new page or a popup on the same page: react to a new target selector.
    if (select) {
      if (select === entry.select || entry.phase === 'error') return true;
      entry.document = document;
      entry.select = select;
      try {
        prepareConfirmation(document, plan, index, store);
        entry.confirmed = true;
        update(index, entry, 'confirm');
        return true;
      } catch (error) {
        update(index, entry, 'error', error.message);
        return false;
      }
    }
    if (!document.querySelector('input[id^="unit_input_"]')) return true;

    // Rally point.
    if (entry.phase === 'opened') {
      entry.document = document;
      const { missing, shortages } = fillAttack(document, plan, index);
      if (missing.length) update(index, entry, 'error', `No input for ${missing.join(', ')}`);
      else if (shortages.length) update(index, entry, 'filled', `Not enough troops: ${shortages.map((item) => `${item.unit} ${item.available}/${item.needed}`).join(', ')}`);
      else update(index, entry, 'filled');
      return entry.phase !== 'error';
    }
    if (newPage) {
      // A new rally point page after filling: the attack was sent, or the game refused it. Never refill.
      entry.document = document;
      const problem = errorText(document);
      if (problem) update(index, entry, 'error', problem);
      else if (entry.confirmed) update(index, entry, 'sent');
      else update(index, entry, 'error', 'The rally point reloaded before the attack was confirmed.');
      return false;
    }
    if (entry.phase === 'confirm') {
      // Same page, confirmation popup gone: it was closed (or sent without a reload). Keep watching
      // in case Enter is pressed again; the form is not refilled.
      entry.select = null;
      update(index, entry, 'filled', 'Confirmation closed. If it was not sent, press Enter again');
    }
    return true;
  }

  function tick() {
    for (const [index, entry] of tabs) {
      if (entry.done) continue;
      if (!check(index, entry)) entry.done = true;
    }
    if (timer !== null && [...tabs.values()].every((entry) => entry.done)) {
      clearInterval(timer);
      timer = null;
    }
  }

  return {
    tick,
    // Opens tabs for attacks [start, end), last attack first, so the rightmost (last) tab holds the
    // first attack: start at the last tab and close each after sending to work through them in order.
    // Returns how many opened; stops at the first blocked pop-up.
    openBatch(start, end) {
      let opened = 0;
      for (let index = end - 1; index >= start; index -= 1) {
        const tab = open(getRallyPointUrl(plan.target.id), attackTabName(plan.target.id, index));
        if (!tab) {
          onUpdate(index, { phase: 'blocked', message: '' });
          break;
        }
        const entry = { tab, phase: 'opened', document: null, done: false };
        tabs.set(index, entry);
        update(index, entry, 'opened');
        opened += 1;
      }
      if (opened > 0 && timer === null) timer = setInterval(tick, intervalMs);
      return opened;
    },
    stop() {
      if (timer !== null) clearInterval(timer);
      timer = null;
    },
    state: (index) => tabs.get(index)?.phase ?? null,
  };
}
