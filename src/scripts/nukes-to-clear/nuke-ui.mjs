import { dialogStyles, mountTribalWarsDialog, notifyTribalWarsUI, escapeHtml } from '../../shared/tribal-wars-ui.mjs';
import { LUCK_RANGE, MORALE_RANGE, nukesToClear } from '../../shared/battle-sim.mjs';
import { listUnits, unitLabel } from '../../shared/units.mjs';
import { NUKE_MAX, normaliseNuke, nukeUnits } from './settings.mjs';

export const DIALOG_ID = 'nukes-to-clear';
export const NUKE_LIMIT = 50;

const STYLES = `
  <style>${dialogStyles('nukes-to-clear', 'nukes-to-clear', { width: 1020 })}
    #nukes-to-clear h2 { margin: 0 0 6px; padding-right: 40px; font-size: 17px; }
    #nukes-to-clear p { margin: 6px 0; }
    #nukes-to-clear [data-close] { position: sticky; top: 0; z-index: 1; float: right; width: 32px; height: 32px; padding: 0; border: 1px solid #9d8b69; border-radius: 2px; background: #f4e4bc; color: #281e14; font-size: 22px; line-height: 1; cursor: pointer; }
    #nukes-to-clear fieldset { margin: 8px 0; padding: 6px 10px; border: 1px solid #c1a264; }
    #nukes-to-clear label { display: inline-block; margin: 4px 12px 4px 0; white-space: nowrap; }
    #nukes-to-clear input[type=number] { box-sizing: border-box; width: calc(5ch + 28px); padding: 2px 4px; }
    #nukes-to-clear input.nukes-to-clear-short { width: calc(3ch + 28px); }
    #nukes-to-clear table { border-collapse: collapse; width: 100%; margin-top: 6px; }
    #nukes-to-clear th, #nukes-to-clear td { padding: 4px 6px; border: 1px solid #c5b18a; text-align: left; vertical-align: top; }
    #nukes-to-clear th { background: #e6d3aa; white-space: nowrap; }
    #nukes-to-clear td:nth-child(-n+2), #nukes-to-clear td:last-child { white-space: nowrap; }
    #nukes-to-clear ol { margin: 6px 0; padding-left: 2em; }
    #nukes-to-clear li { margin: 2px 0; }
    #nukes-to-clear [data-headline] { font-weight: bold; font-size: 15px; }
    #nukes-to-clear .nukes-to-clear-note { color: #6b5a3c; font-size: 12px; }
  </style>
`;

function headline(count) {
  if (count.result === 'cleared') return count.clearedBy === 1 ? 'Cleared by nuke 1.' : `Cleared by nuke ${count.clearedBy}: the village takes ${count.clearedBy - 1} nuke${count.clearedBy === 2 ? '' : 's'} first.`;
  if (count.result === 'stuck') return "This nuke can't clear it: it kills no defenders and does no damage to the wall.";
  return `Not cleared after ${NUKE_LIMIT} nukes.`;
}

const total = (units) => Object.values(units).reduce((sum, count) => sum + count, 0);

// Share of the troops lost, as a whole percent; "under 1%" rather than 0% when some died.
export function percentLost(before, losses) {
  const lost = total(losses);
  if (lost === 0) return '0%';
  const percent = Math.round((100 * lost) / total(before));
  return percent === 0 ? 'under 1%' : `${percent}%`;
}

// One line per nuke for the list.
function roundLine(round, nuke) {
  if (round.winner === 'attacker') return `Village cleared. The nuke loses ${percentLost(nuke, round.losses.attacker)} of its troops.`;
  const wall = round.wallAfter === round.wallBefore ? `Wall stays at ${round.wallBefore}.` : `Wall ${round.wallBefore} → ${round.wallAfter}.`;
  return `Nuke lost. It kills ${percentLost(round.before, round.losses.defender)} of the defenders. ${wall}`;
}

// One row per nuke for the Verbose table.
function roundCells(round) {
  const lost = round.winner === 'defender';
  return [
    lost ? 'Nuke lost' : 'Village cleared',
    String(round.wallBefore),
    lost ? 'All' : listUnits(round.losses.attacker) || 'None',
    listUnits(round.after) || 'None',
    lost ? String(round.wallAfter) : '-',
  ];
}

// When the page doesn't show the wall (a report without scouted buildings), count with a full wall and say so.
const ESTIMATED_WALL = 20;

// The dialog: the defence it read, the wall and the nuke (both editable), and one row per nuke until it is cleared.
// With Boost wall every nuke meets a level 20 wall, as if the defender rebuilt it at once after each attack.
// night is the world's night bonus (readNightBonus): the Night bonus box shows only when the world has one.
export function mountNukesToClear(document, { source, unitStats, settings, night = { active: false } }) {
  const nightFactor = night.active ? night.defenceFactor ?? 2 : null;
  if (document.getElementById(DIALOG_ID)) throw new Error('Nukes to Clear is already open.');
  const units = nukeUnits(unitStats);
  const nuke = settings.load(unitStats);
  const buffs = source.buffs ?? { units: {}, wallEffectiveness: 0 };
  const defenders = Object.keys(source.units).filter((unit) => source.units[unit] > 0);
  const percentInput = (name, value) => `<input type="number" class="nukes-to-clear-short" step="any" name="${escapeHtml(name)}" value="${escapeHtml(String(value ?? 0))}">%`;
  const buffInputs = [
    `<label title="From the village's Active effects">Wall effectiveness ${percentInput('wallEffectiveness', buffs.wallEffectiveness)}</label>`,
    `<label title="The village's defence flag, if any">Flag ${percentInput('flag', 0)}</label>`,
    ...defenders.map((unit) => `<label title="${escapeHtml(unitLabel(unit))} defence">${escapeHtml(unitLabel(unit))} ${percentInput(`buff-${unit}`, buffs.units?.[unit])}</label>`),
  ].join('');
  const nukeInputs = units.map((unit) => `<label>${escapeHtml(unitLabel(unit))} <input type="number" min="0" max="${NUKE_MAX}" step="1" name="nuke-${escapeHtml(unit)}" value="${nuke[unit] ?? 0}"></label>`).join('');

  const dialog = mountTribalWarsDialog(document, {
    id: DIALOG_ID,
    title: 'Nukes to Clear',
    labelledBy: 'nukes-to-clear-title',
    classPrefix: 'nukes-to-clear',
    content: `${STYLES}
      <button type="button" class="btn" data-close aria-label="Close" title="Close">&times;</button>
      <h2 id="nukes-to-clear-title">Nukes to Clear: ${escapeHtml(source.title)}</h2>
      <p>${escapeHtml(source.note)} <strong data-defence>${escapeHtml(listUnits(source.units) || 'No troops')}</strong></p>
      <form>
        <label>Wall <input type="number" class="nukes-to-clear-short" min="0" max="20" step="1" name="wall" value="${source.wall ?? ESTIMATED_WALL}"></label>
        ${source.wall === null ? `<strong data-wall-missing>Wall not on this page: ${ESTIMATED_WALL} is an estimate. Enter the real level if you know it.</strong>` : ''}
        <label title="Wall level 20 for every nuke"><input type="checkbox" name="boostWall"> Boost wall</label>
        ${nightFactor ? `<label title="Defence ×${escapeHtml(String(nightFactor))} for every nuke"><input type="checkbox" name="night"> Night bonus</label>` : ''}
        <label>Luck <input type="number" class="nukes-to-clear-short" min="${LUCK_RANGE.min}" max="${LUCK_RANGE.max}" step="1" name="luck" value="0">%</label>
        <label>Morale <input type="number" class="nukes-to-clear-short" min="${MORALE_RANGE.min}" max="${MORALE_RANGE.max}" step="1" name="morale" value="${source.morale ?? 100}">%</label>
        <fieldset><legend>Defence buffs</legend>${buffInputs}</fieldset>
        <fieldset><legend>Nuke</legend>${nukeInputs}</fieldset>
        <button type="button" class="btn" data-save>Save nuke</button>
        <label><input type="checkbox" name="verbose"> Verbose</label>
      </form>
      <p data-headline role="status"></p>
      <ol data-list></ol>
      <table data-table hidden>
        <thead><tr><th>Result</th><th>Wall</th><th>Nuke losses</th><th>Defence left</th><th>Wall after</th></tr></thead>
        <tbody data-rounds></tbody>
      </table>
      <p class="nukes-to-clear-note">The defence buffs come from the page: the village's Active effects, or the report's Buffs row (a report shows no wall effectiveness). Enter a defence flag yourself. Attack buffs on the nuke are not counted. The same luck and morale are used for every nuke. The wall after a lost nuke uses that nuke's rams.</p>`,
  });
  const root = dialog.element;
  const form = root.querySelector('form');

  const readNuke = () => normaliseNuke(Object.fromEntries(units.map((unit) => [unit, form.elements[`nuke-${unit}`].value])), unitStats);
  const readLuck = () => {
    const text = form.elements.luck.value.trim();
    const luck = Number(text);
    return text === '' ? 0 : Number.isFinite(luck) && luck >= LUCK_RANGE.min && luck <= LUCK_RANGE.max ? luck : null;
  };
  const readMorale = () => {
    const text = form.elements.morale.value.trim();
    const morale = Number(text);
    return text !== '' && Number.isFinite(morale) && morale >= MORALE_RANGE.min && morale <= MORALE_RANGE.max ? morale : null;
  };
  // The defender's buffs in battle-sim's shape, or null when a box isn't a number from -100.
  const readBuffs = () => {
    const percent = (name) => {
      const text = form.elements[name].value.trim();
      const value = text === '' ? 0 : Number(text);
      return Number.isFinite(value) && value >= -100 ? value : null;
    };
    const values = { wallEffectiveness: percent('wallEffectiveness'), flag: percent('flag'), units: Object.fromEntries(defenders.map((unit) => [unit, percent(`buff-${unit}`)])) };
    return [values.wallEffectiveness, values.flag, ...Object.values(values.units)].includes(null) ? null : values;
  };
  const readWall = () => {
    const text = form.elements.wall.value.trim();
    const level = Number(text);
    return text !== '' && Number.isInteger(level) && level >= 0 && level <= 20 ? level : null;
  };

  function update() {
    const rows = root.querySelector('[data-rounds]');
    const list = root.querySelector('[data-list]');
    rows.replaceChildren();
    list.replaceChildren();
    const verbose = form.elements.verbose.checked;
    root.querySelector('[data-table]').hidden = !verbose;
    list.hidden = verbose;
    const boostWall = form.elements.boostWall.checked;
    form.elements.wall.disabled = boostWall;
    const wall = boostWall ? 20 : readWall();
    const nukeUnitsNow = readNuke();
    const message = root.querySelector('[data-headline]');
    const luck = readLuck();
    if (wall === null) { message.textContent = 'Enter a wall level from 0 to 20.'; return null; }
    if (luck === null) { message.textContent = `Enter luck from ${LUCK_RANGE.min}% to +${LUCK_RANGE.max}%.`; return null; }
    const morale = readMorale();
    if (morale === null) { message.textContent = `Enter morale from ${MORALE_RANGE.min}% to ${MORALE_RANGE.max}%.`; return null; }
    const defenceBuffs = readBuffs();
    if (defenceBuffs === null) { message.textContent = 'Enter each buff as a percent, -100 or more.'; return null; }
    if (units.some((unit) => Number(form.elements[`nuke-${unit}`].value) > NUKE_MAX)) { message.textContent = `Enter up to ${NUKE_MAX} of each unit.`; return null; }
    if (Object.keys(nukeUnitsNow).length === 0) { message.textContent = 'Enter the units of one nuke.'; return null; }
    const nightNow = nightFactor && form.elements.night.checked ? nightFactor : 1;
    const count = nukesToClear(source.units, nukeUnitsNow, { wall, luck, morale, nightFactor: nightNow, buffs: defenceBuffs, unitStats, rebuildWall: boostWall, limit: NUKE_LIMIT });
    message.textContent = headline(count);
    for (const round of count.rounds) {
      const item = document.createElement('li');
      item.textContent = roundLine(round, nukeUnitsNow);
      list.append(item);
      const row = document.createElement('tr');
      for (const text of roundCells(round)) {
        const cell = document.createElement('td');
        cell.textContent = text;
        row.append(cell);
      }
      rows.append(row);
    }
    return count;
  }

  form.addEventListener('input', update);
  form.addEventListener('submit', (event) => event.preventDefault());
  root.querySelector('[data-save]').addEventListener('click', () => {
    settings.save(readNuke(), unitStats);
    notifyTribalWarsUI(document, 'success', 'Nuke saved for this world.');
  });
  root.querySelector('[data-close]').addEventListener('click', () => dialog.close());
  const count = update();
  return { element: root, count, update, close: () => dialog.close() };
}
