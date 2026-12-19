import { mountTribalWarsDialog, notifyTribalWarsUI, escapeHtml } from '../../shared/tribal-wars-ui.mjs';
import { buildingName } from '../../shared/buildings.mjs';
import { parseLastCoordinates } from '../../shared/coordinates.mjs';
import { fillUnits, selectCatapultTarget } from './rally-point.mjs';
import { DIALOG_ID, STYLES, formatUnits } from './styles.mjs';

function targetFromPage(document) {
  const id = new URLSearchParams(document.location.search).get('target');
  const field = document.querySelector('.target-input-field, #place_target input[name="input"]');
  return { id: id && /^\d+$/.test(id) ? id : null, coord: parseLastCoordinates(field?.value)?.coord ?? null };
}

// Rally point: choose a saved attack and fill its units. The player then clicks Attack.
export function mountRallyUI(document, { store }) {
  if (document.getElementById(DIALOG_ID)) throw new Error('Farm Shaper is already open.');
  const pageTarget = targetFromPage(document);
  const plan = (pageTarget.id && store.getPlan(pageTarget.id)) || (pageTarget.coord && store.findPlanByCoordinates(pageTarget.coord));
  if (!plan) throw new Error('No saved plan for this target. Run Farm Shaper on a scout report first, then open the rally point from there.');

  const next = Math.min(plan.next ?? 0, plan.waves.length);
  const rows = plan.waves.map((wave, index) => `
    <tr class="${index < next ? 'farm-shaper-done' : index === next ? 'farm-shaper-next' : ''}">
      <td>${index + 1}</td>
      <td>${wave.target ? escapeHtml(buildingName(wave.target)) : '-'}</td>
      <td>${escapeHtml(formatUnits(wave.units))}</td>
      <td><button type="button" class="btn" data-fill="${index}">Fill</button></td>
    </tr>`).join('');
  const dialog = mountTribalWarsDialog(document, {
    id: DIALOG_ID,
    title: 'FarmShaper',
    labelledBy: 'farm-shaper-title',
    classPrefix: 'farm-shaper',
    content: `${STYLES}
      <button type="button" class="btn" data-close aria-label="Close" title="Close">&times;</button>
      <h2 id="farm-shaper-title">Farm Shaper: ${escapeHtml(plan.target.name)} (${escapeHtml(plan.target.coord)})</h2>
      <p>${next >= plan.waves.length ? 'Every attack in this plan has been prepared. Scout the village again for a fresh plan.' : `Next attack: ${next + 1} of ${plan.waves.length}.`} Filling only enters the units; you still click Attack yourself. Run the script again on the confirmation page to set the catapult target.</p>
      <table><thead><tr><th>#</th><th>Catapult target</th><th>Units</th><th></th></tr></thead><tbody>${rows}</tbody></table>
      <p data-status role="status" aria-live="polite"></p>
    `,
  });
  const panel = dialog.element;
  const status = panel.querySelector('[data-status]');
  panel.querySelector('[data-close]').addEventListener('click', () => dialog.close());
  for (const button of panel.querySelectorAll('[data-fill]')) {
    button.addEventListener('click', () => {
      const index = Number(button.getAttribute('data-fill'));
      const wave = plan.waves[index];
      const { missing, shortages } = fillUnits(document, wave.units);
      if (missing.length) {
        status.textContent = `The rally point has no input for: ${missing.join(', ')}.`;
        notifyTribalWarsUI(document, 'error', status.textContent);
        return;
      }
      store.setPending(plan.target.id, index);
      const message = `Attack ${index + 1}${wave.target ? ` (${buildingName(wave.target)})` : ''} filled.${shortages.length ? ` Not enough troops: ${shortages.map((item) => `${item.unit} ${item.available}/${item.needed}`).join(', ')}.` : ''}`;
      notifyTribalWarsUI(document, shortages.length ? 'error' : 'success', message);
      dialog.close();
    });
  }
  if (!dialog.gameManaged) panel.addEventListener('close', () => panel.remove());
  return panel;
}

// Confirmation page: select the catapult target for the attack that was just filled.
export function applyPendingTarget(document, { store }) {
  const pending = store.getPending();
  if (!pending) throw new Error('No Farm Shaper attack is waiting. Fill one at the rally point first.');
  const plan = store.getPlan(pending.targetId);
  const wave = plan?.waves?.[pending.index];
  if (!wave) {
    store.clearPending();
    throw new Error('The saved plan for this attack no longer exists.');
  }
  const anchors = [...document.querySelectorAll('.village_anchor[data-id]')];
  if (anchors.length > 0 && !anchors.some((anchor) => anchor.getAttribute('data-id') === String(pending.targetId))) {
    throw new Error(`This attack is not going to ${plan.target.name} (${plan.target.coord}). Nothing was changed.`);
  }
  if (wave.target) selectCatapultTarget(document, wave.target);
  store.markPrepared(pending.targetId, pending.index);
  store.clearPending();
  const message = wave.target ? `Catapult target set to ${buildingName(wave.target)}. Check it, then send the attack.` : 'Ram attack: no catapult target needed. Check it, then send the attack.';
  notifyTribalWarsUI(document, 'success', message);
  return { wave, message };
}
