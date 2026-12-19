import { mountTribalWarsDialog, notifyTribalWarsUI, escapeHtml } from '../../shared/tribal-wars-ui.mjs';
import { buildingName, isCatapultTarget, minimumLevel } from '../../shared/buildings.mjs';
import { formatDuration, travelMinutes } from '../../shared/coordinates.mjs';
import { createShapingPlan } from './shaping-plan.mjs';
import { normalizeSettings } from './settings.mjs';
import { DIALOG_ID, STYLES, formatUnits } from './styles.mjs';

const ESCORT_EXCLUDED = ['ram', 'catapult', 'snob', 'knight', 'militia'];

function levelOptions(id, scouted, selected, buildingInfo) {
  const minimum = id === 'wall' ? 0 : minimumLevel(id, buildingInfo);
  const options = [`<option value="keep"${selected === null ? ' selected' : ''}>Keep</option>`];
  for (let level = minimum; level <= Math.max(scouted, minimum); level += 1) {
    options.push(`<option value="${level}"${selected === level ? ' selected' : ''}>${level}</option>`);
  }
  return options.join('');
}

export function mountReportUI(document, { report, world = {}, store, currentVillage = null, getRallyPointUrl, navigate }) {
  if (document.getElementById(DIALOG_ID)) throw new Error('Farm Shaper is already open.');
  if (!report.defender?.id) throw new Error('This report has no target village.');
  if (!report.buildings) throw new Error('This report has no scouted buildings. Open a scout report where the buildings were seen.');

  const buildingInfo = world.buildings ?? {};
  const unitInfo = world.units ?? {};
  const settings = normalizeSettings(store.loadSettings(), buildingInfo);
  const scouted = Object.entries(report.buildings).filter(([id, level]) => level > 0 && (id === 'wall' || isCatapultTarget(id)));
  const rank = (id) => (id === 'wall' ? -1 : settings.priority.indexOf(id) === -1 ? 99 : settings.priority.indexOf(id));
  scouted.sort(([first], [second]) => rank(first) - rank(second));
  const escortUnits = Object.keys(unitInfo).filter((unit) => !ESCORT_EXCLUDED.includes(unit));
  const target = report.defender;

  const buildingRows = scouted.map(([id, level], index) => `
    <tr data-building="${escapeHtml(id)}">
      <td>${escapeHtml(buildingName(id))}</td>
      <td>${level}</td>
      <td><select name="target-${escapeHtml(id)}" aria-label="Target level for ${escapeHtml(buildingName(id))}">${levelOptions(id, level, settings.targets[id] ?? null, buildingInfo)}</select></td>
      <td>${id === 'wall' ? 'Rams' : `<input type="number" name="order-${escapeHtml(id)}" min="1" value="${index + 1}" aria-label="Order for ${escapeHtml(buildingName(id))}">`}</td>
    </tr>`).join('');
  const escortInputs = escortUnits.map((unit) => `<label>${escapeHtml(unit)} <input type="number" min="0" name="escort-${escapeHtml(unit)}" value="${settings.escort[unit] ?? 0}"></label>`).join('');

  const dialog = mountTribalWarsDialog(document, {
    id: DIALOG_ID,
    title: 'FarmShaper',
    labelledBy: 'farm-shaper-title',
    classPrefix: 'farm-shaper',
    content: `${STYLES}
      <button type="button" class="btn" data-close aria-label="Close" title="Close">&times;</button>
      <h2 id="farm-shaper-title">Farm Shaper: ${escapeHtml(target.name)} (${escapeHtml(target.coord)})</h2>
      <p data-summary></p>
      <ul class="farm-shaper-warning" data-warnings hidden></ul>
      <form>
        <label>Strategy
          <select name="strategy">
            <option value="fewest-catapults"${settings.strategy === 'fewest-catapults' ? ' selected' : ''}>Fewest catapults (one level per attack)</option>
            <option value="fewest-attacks"${settings.strategy === 'fewest-attacks' ? ' selected' : ''}>Fewest attacks (one attack per building)</option>
          </select>
        </label>
        <h3>Scouted buildings</h3>
        <table><thead><tr><th>Building</th><th>Level</th><th>Target level</th><th>Order</th></tr></thead><tbody>${buildingRows}</tbody></table>
        <details>
          <summary>Settings</summary>
          <p>
            <label>Catapult damage multiplier <input type="number" name="catapultMultiplier" min="0.1" step="0.05" value="${settings.catapultMultiplier}"></label>
            <label>Ram damage multiplier <input type="number" name="ramMultiplier" min="0.1" step="0.05" value="${settings.ramMultiplier}"></label>
            <label>Max catapults per attack (0 = no limit) <input type="number" name="maxCatapultsPerAttack" min="0" value="${settings.maxCatapultsPerAttack}"></label>
            <label><input type="checkbox" name="ramsWithFirstCatapults"${settings.ramsWithFirstCatapults ? ' checked' : ''}> Send rams with the first catapult attack</label>
          </p>
          ${escortInputs ? `<p>Escort sent with every attack:<br>${escortInputs}</p>` : ''}
          <p>Numbers assume an empty village, no tech and 100% morale. Compare them with the in-game simulator and adjust the multipliers if needed.</p>
        </details>
      </form>
      <h3>Attacks</h3>
      <table><thead><tr><th>#</th><th>Catapult target</th><th>Levels</th><th>Units</th></tr></thead><tbody data-waves></tbody></table>
      <p data-totals></p>
      <div class="farm-shaper-actions">
        <button type="button" class="btn" data-open>Save plan and open rally point</button>
        <button type="button" class="btn" data-defaults>Save settings as default</button>
        <button type="button" class="btn" data-delete hidden>Delete saved plan</button>
      </div>
      <p data-status role="status" aria-live="polite"></p>
    `,
  });
  const panel = dialog.element;
  const form = panel.querySelector('form');
  const waveRows = panel.querySelector('[data-waves]');
  const warningList = panel.querySelector('[data-warnings]');
  const status = panel.querySelector('[data-status]');
  const deleteButton = panel.querySelector('[data-delete]');
  let plan = null;

  function readSettings() {
    const targets = { ...settings.targets };
    const order = [];
    for (const [id] of scouted) {
      const value = form.elements[`target-${id}`].value;
      targets[id] = value === 'keep' ? null : Number(value);
      if (id !== 'wall') order.push([id, Number(form.elements[`order-${id}`].value)]);
    }
    order.sort((first, second) => first[1] - second[1]);
    const priority = [...order.map(([id]) => id), ...settings.priority.filter((id) => !order.some(([other]) => other === id))];
    const escort = {};
    for (const unit of escortUnits) {
      const count = Number(form.elements[`escort-${unit}`].value);
      if (Number.isInteger(count) && count > 0) escort[unit] = count;
    }
    return normalizeSettings({
      targets,
      priority,
      escort,
      strategy: form.elements.strategy.value,
      catapultMultiplier: Number(form.elements.catapultMultiplier.value),
      ramMultiplier: Number(form.elements.ramMultiplier.value),
      maxCatapultsPerAttack: Number(form.elements.maxCatapultsPerAttack.value),
      ramsWithFirstCatapults: form.elements.ramsWithFirstCatapults.checked,
    }, buildingInfo);
  }

  function render() {
    status.textContent = '';
    const saved = store.getPlan(target.id);
    deleteButton.hidden = !saved;
    const parts = [report.id ? `Report ${report.id}.` : '', target.player ? `Owner: ${target.player.name}.` : 'Barbarian village.'];
    if (saved) parts.push(`A saved plan exists (${saved.next ?? 0} of ${saved.waves.length} attacks prepared).`);
    if (currentVillage && target.x !== null && unitInfo.ram?.speed) {
      parts.push(`Ram travel time from ${currentVillage.coord}: ${formatDuration(travelMinutes(currentVillage, target, Number(unitInfo.ram.speed)))}.`);
    }
    panel.querySelector('[data-summary]').textContent = parts.filter(Boolean).join(' ');

    try {
      plan = createShapingPlan({ buildings: report.buildings, settings: readSettings(), buildingInfo, availableUnits: Object.keys(unitInfo).length ? Object.keys(unitInfo) : null, defenderUnits: report.defenderUnits });
    } catch (problem) {
      plan = null;
      warningList.replaceChildren(Object.assign(document.createElement('li'), { textContent: problem.message }));
      warningList.hidden = false;
      waveRows.replaceChildren();
      return;
    }
    warningList.replaceChildren(...plan.warnings.map((warning) => Object.assign(document.createElement('li'), { textContent: warning })));
    warningList.hidden = plan.warnings.length === 0;
    waveRows.replaceChildren(...plan.waves.map((wave, index) => {
      const row = document.createElement('tr');
      const levels = [wave.target ? `${wave.from} → ${wave.to}` : '', wave.wall ? `wall ${wave.wall.from} → ${wave.wall.to}` : ''].filter(Boolean).join(', ');
      for (const text of [String(index + 1), wave.target ? buildingName(wave.target) : '-', levels, formatUnits(wave.units)]) {
        row.append(Object.assign(document.createElement('td'), { textContent: text }));
      }
      return row;
    }));
    if (plan.waves.length === 0) waveRows.innerHTML = '<tr><td colspan="4">Nothing to shape: this village already matches your targets.</td></tr>';
    panel.querySelector('[data-totals]').textContent = plan.waves.length ? `Total: ${formatUnits(plan.totals)} in ${plan.waves.length} attack${plan.waves.length === 1 ? '' : 's'}.` : '';
    panel.querySelector('[data-open]').disabled = plan.waves.length === 0;
  }

  form.addEventListener('input', render);
  form.addEventListener('change', render);
  form.addEventListener('submit', (event) => event.preventDefault());
  panel.querySelector('[data-close]').addEventListener('click', () => dialog.close());
  panel.querySelector('[data-defaults]').addEventListener('click', () => {
    status.textContent = store.saveSettings(readSettings()) ? 'Settings saved for this world.' : 'Could not save settings.';
  });
  deleteButton.addEventListener('click', () => {
    store.deletePlan(target.id);
    render();
    status.textContent = 'Saved plan deleted.';
  });
  panel.querySelector('[data-open]').addEventListener('click', () => {
    try {
      if (!plan || plan.waves.length === 0) throw new Error('There are no attacks to save.');
      store.savePlan({ target: { id: target.id, name: target.name, coord: target.coord }, reportId: report.id, waves: plan.waves, next: 0 });
      navigate(getRallyPointUrl(target.id));
    } catch (problem) {
      status.textContent = problem.message;
      notifyTribalWarsUI(document, 'error', problem.message);
    }
  });
  if (!dialog.gameManaged) panel.addEventListener('close', () => panel.remove());
  render();
  return panel;
}
