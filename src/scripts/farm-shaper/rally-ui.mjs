import { mountTribalWarsDialog, notifyTribalWarsUI, escapeHtml } from '../../shared/tribal-wars-ui.mjs';
import { buildingName } from '../../shared/buildings.mjs';
import { parseLastCoordinates } from '../../shared/coordinates.mjs';
import { catapultTargetSelect } from './rally-point.mjs';
import { TABS_PER_BATCH, batchRanges, createAttackTabs, fillAttack, parseAttackTabName, prepareConfirmation } from './attack-tabs.mjs';
import { DIALOG_ID, STYLES, formatUnits } from './styles.mjs';

const PHASE_LABELS = {
  opened: 'Opening…',
  filled: 'Troops filled: press Enter',
  confirm: 'Target set: press Enter to send',
  sent: 'Sent',
  closed: 'Tab closed',
  blocked: 'Pop-up blocked',
  error: 'Problem',
};

function targetFromPage(document) {
  const id = new URLSearchParams(document.location.search).get('target');
  const field = document.querySelector('.target-input-field, #place_target input[name="input"]');
  return { id: id && /^\d+$/.test(id) ? id : null, coord: parseLastCoordinates(field?.value)?.coord ?? null };
}

// Rally point: open the planned attacks in tabs, a batch at a time, with troops already filled in.
export function mountRallyUI(document, { store, getRallyPointUrl, open = (url, name) => document.defaultView.open(url, name), setInterval, clearInterval, batchSize = TABS_PER_BATCH }) {
  if (document.getElementById(DIALOG_ID)) throw new Error('Farm Shaper is already open.');
  const pageTarget = targetFromPage(document);
  const plan = (pageTarget.id && store.getPlan(pageTarget.id)) || (pageTarget.coord && store.findPlanByCoordinates(pageTarget.coord));
  if (!plan) throw new Error('No saved plan for this target. Run Farm Shaper on a scout report first, then open the rally point from there.');

  const next = Math.min(plan.next ?? 0, plan.waves.length);
  const ranges = batchRanges(plan.waves.length, batchSize);
  const rows = plan.waves.map((wave, index) => `
    <tr data-wave="${index}" class="${index < next ? 'farm-shaper-done' : ''}">
      <td>${index + 1}</td>
      <td>${wave.target ? escapeHtml(buildingName(wave.target)) : '-'}</td>
      <td>${escapeHtml(formatUnits(wave.units))}</td>
      <td data-state>${index < next ? 'Prepared earlier' : ''}</td>
    </tr>`).join('');
  const buttons = ranges.map(({ start, end }, batch) => `<button type="button" class="btn" data-batch="${batch}">Open attacks ${start + 1}–${end}</button>`).join('');
  const dialog = mountTribalWarsDialog(document, {
    id: DIALOG_ID,
    title: 'FarmShaper',
    labelledBy: 'farm-shaper-title',
    classPrefix: 'farm-shaper',
    content: `${STYLES}
      <button type="button" class="btn" data-close aria-label="Close" title="Close">&times;</button>
      <h2 id="farm-shaper-title">Farm Shaper: ${escapeHtml(plan.target.name)} (${escapeHtml(plan.target.coord)})</h2>
      <p>${plan.waves.length} attack${plan.waves.length === 1 ? '' : 's'}${next > 0 ? `, ${next} prepared earlier` : ''}. Each button opens up to ${batchSize} tabs with the troops filled in, in reverse: the <strong>last tab holds the first attack</strong>. Start at the last tab, press <strong>Enter</strong> to confirm and <strong>Enter</strong> again to send (the catapult target is selected for you), then close it and carry on with the tab before it. <strong>Keep this tab open</strong> while you work through the tabs.</p>
      <p>Your browser will block all but the first tab unless you allow pop-ups for this site.</p>
      <div class="farm-shaper-actions">${buttons}</div>
      <p data-status role="status" aria-live="polite"></p>
      <table><thead><tr><th>#</th><th>Catapult target</th><th>Units</th><th>Status</th></tr></thead><tbody>${rows}</tbody></table>
    `,
  });
  const panel = dialog.element;
  const status = panel.querySelector('[data-status]');
  const tabs = createAttackTabs({
    plan,
    store,
    getRallyPointUrl,
    open,
    setInterval,
    clearInterval,
    onUpdate(index, { phase, message }) {
      const row = panel.querySelector(`tr[data-wave="${index}"]`);
      if (!row) return;
      row.querySelector('[data-state]').textContent = !message ? PHASE_LABELS[phase] : phase === 'error' ? message : `${PHASE_LABELS[phase]}: ${message}`;
      row.classList.toggle('farm-shaper-done', phase === 'sent');
      row.classList.toggle('farm-shaper-next', phase === 'filled' || phase === 'confirm');
    },
  });

  for (const button of panel.querySelectorAll('[data-batch]')) {
    button.addEventListener('click', () => {
      const { start, end } = ranges[Number(button.getAttribute('data-batch'))];
      const opened = tabs.openBatch(start, end);
      if (opened === end - start) {
        status.textContent = `Opened attacks ${start + 1}–${end}.`;
        button.textContent = `Reopen attacks ${start + 1}–${end}`;
      } else {
        status.textContent = `Opened ${opened} of ${end - start} tabs: the browser blocked the rest. Don't send these yet, as the first attacks of the batch are missing. Allow pop-ups for this site, then click the button again.`;
        notifyTribalWarsUI(document, 'error', status.textContent);
      }
    });
  }
  panel.querySelector('[data-close]').addEventListener('click', () => {
    tabs.stop();
    dialog.close();
  });
  if (!dialog.gameManaged) panel.addEventListener('close', () => { tabs.stop(); panel.remove(); });
  const firstOpen = ranges.findIndex(({ end }) => end > next);
  panel.querySelector(`[data-batch="${firstOpen === -1 ? 0 : firstOpen}"]`)?.focus();
  return Object.assign(panel, { attackTabs: tabs });
}

function attackForTab(document, store) {
  const attack = parseAttackTabName(document.defaultView?.name);
  if (!attack) return null;
  const plan = store.getPlan(attack.targetId);
  if (!plan?.waves?.[attack.index]) throw new Error('The saved plan for this attack no longer exists.');
  return { plan, index: attack.index, wave: plan.waves[attack.index] };
}

// Run by hand in an attack tab (for example if the dialog's tab was closed): fills that tab's attack
// on the rally point, or selects its catapult target on the confirmation. Returns null in other tabs.
export function applyAttackTab(document, { store }) {
  const attack = attackForTab(document, store);
  if (!attack) return null;
  const { plan, index, wave } = attack;
  const what = wave.target ? buildingName(wave.target) : 'rams only';
  if (catapultTargetSelect(document)) {
    prepareConfirmation(document, plan, index, store);
    const message = wave.target ? `Attack ${index + 1}: catapult target set to ${what}.` : `Attack ${index + 1}: rams only, no catapult target needed.`;
    notifyTribalWarsUI(document, 'success', message);
    return { wave, message };
  }
  const { missing, shortages } = fillAttack(document, plan, index);
  if (missing.length) throw new Error(`The rally point has no input for: ${missing.join(', ')}.`);
  const message = `Attack ${index + 1} (${what}) filled.${shortages.length ? ` Not enough troops: ${shortages.map((item) => `${item.unit} ${item.available}/${item.needed}`).join(', ')}.` : ''}`;
  notifyTribalWarsUI(document, shortages.length ? 'error' : 'success', message);
  return { wave, message };
}

// Confirmation page run by hand outside an attack tab: there is no way to know which attack it is.
export function applyTabTarget(document, { store }) {
  const result = applyAttackTab(document, { store });
  if (!result) throw new Error('This tab was not opened by Farm Shaper. Open the attacks from the rally point dialog.');
  return result;
}
