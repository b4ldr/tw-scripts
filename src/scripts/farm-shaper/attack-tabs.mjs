// Opens one tab per attack and fills each from this (opener) tab. The game is one origin, so the
// opener can reach into each tab it opened: it fills the troops when the rally point loads and picks
// the catapult target when the confirmation page appears. The player presses Enter in each tab to
// confirm and again to send. Nothing is filled again after that, so a tab never prepares two attacks.
// The watcher only works while the opener tab stays open.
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

function pageKind(document) {
  if (catapultTargetSelect(document)) return 'confirm';
  if (document.querySelector('input[id^="unit_input_"]')) return 'rally';
  return null;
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

// open(url, name) opens a tab (window.open). onUpdate(index, state) reports progress for the UI.
export function createAttackTabs({ plan, store, getRallyPointUrl, open, onUpdate = () => {}, setInterval = globalThis.setInterval, clearInterval = globalThis.clearInterval, intervalMs = 400 }) {
  const tabs = new Map();
  let timer = null;

  function update(index, entry, phase, message = '') {
    entry.phase = phase;
    onUpdate(index, { phase, message });
  }

  function check(index, entry) {
    const { closed, document } = readDocument(entry.tab);
    if (closed) {
      if (!['sent', 'error'].includes(entry.phase)) update(index, entry, 'closed');
      return false;
    }
    if (!document || document === entry.document) return true;
    const kind = pageKind(document);
    if (!kind) return true;
    const wave = plan.waves[index];

    if (entry.phase === 'opened' && kind === 'rally') {
      entry.document = document;
      const { missing, shortages } = fillUnits(document, wave.units);
      focusFirstFilled(document, wave.units);
      if (missing.length) update(index, entry, 'error', `No input for ${missing.join(', ')}`);
      else if (shortages.length) update(index, entry, 'filled', `Not enough troops: ${shortages.map((item) => `${item.unit} ${item.available}/${item.needed}`).join(', ')}`);
      else update(index, entry, 'filled');
      return entry.phase !== 'error';
    }
    if (kind === 'confirm' && ['opened', 'filled'].includes(entry.phase)) {
      entry.document = document;
      try {
        const anchors = [...document.querySelectorAll('.village_anchor[data-id]')];
        if (anchors.length > 0 && !anchors.some((anchor) => anchor.getAttribute('data-id') === String(plan.target.id))) {
          throw new Error(`Not going to ${plan.target.name} (${plan.target.coord}): target not set`);
        }
        if (wave.target) selectCatapultTarget(document, wave.target);
        focusSubmit(document);
        store.markPrepared(plan.target.id, index);
        update(index, entry, 'confirm');
      } catch (error) {
        update(index, entry, 'error', error.message);
        return false;
      }
      return true;
    }
    if (kind === 'rally' && ['filled', 'confirm'].includes(entry.phase)) {
      // Back on the rally point: either the attack was sent, or the game refused it.
      entry.document = document;
      const problem = errorText(document);
      update(index, entry, problem ? 'error' : entry.phase === 'confirm' ? 'sent' : 'error', problem ?? (entry.phase === 'confirm' ? '' : 'The rally point reloaded before the attack was confirmed.'));
      return false;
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
    // Opens tabs for attacks [start, end). Returns how many opened; stops at the first blocked pop-up.
    openBatch(start, end) {
      let opened = 0;
      for (let index = start; index < end; index += 1) {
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
