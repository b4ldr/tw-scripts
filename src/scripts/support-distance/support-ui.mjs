import { DEFAULT_RED_DISTANCE, FIXED_STEPS } from './settings.mjs';
import { bandColor, bandLabel, deriveBandLimits, distanceBand, gradientColor, parseMaxDistance, relativePosition } from '../../shared/distance-bands.mjs';
import { escapeHtml, notifyTribalWarsUI } from '../../shared/tribal-wars-ui.mjs';
import { tickRows } from '../../shared/row-checkboxes.mjs';

export const PANEL_ID = 'support-distance';
const STYLE_ID = 'support-distance-style';
const COLOR_VARIABLE = '--support-distance-color';
const COLOR_ATTRIBUTE = 'data-support-distance-color';
const BAND_ATTRIBUTE = 'data-support-distance-band';

// Each coloured row carries its colour in a CSS variable. The game styles table cells itself;
// !important makes sure the colour wins (unverified in game).
const STYLES = `
  tr[${COLOR_ATTRIBUTE}] > td { background-color: var(${COLOR_VARIABLE}) !important; }
  #${PANEL_ID} { margin: 8px 0; padding: 6px 10px; border: 1px solid #9d8b69; background: #f4e4bc; color: #281e14; }
  #${PANEL_ID} p { margin: 4px 0; }
  #${PANEL_ID} ul { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 8px; margin: 4px 0; padding: 0; list-style: none; }
  #${PANEL_ID} li { padding: 2px 8px; border: 1px solid #9d8b69; border-radius: 3px; }
  #${PANEL_ID} li.support-distance-scale { width: 120px; height: 1em; padding: 0; background: linear-gradient(to right, ${gradientColor(0)}, ${gradientColor(0.5)}, ${gradientColor(1)}); }
  #${PANEL_ID} form { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 12px; margin: 4px 0; }
  #${PANEL_ID} fieldset { display: flex; gap: 12px; margin: 0; padding: 0; border: 0; }
  #${PANEL_ID} input[name=redDistance] { width: 60px; }
  #${PANEL_ID} [hidden] { display: none; }
`;

function writeStyles(document) {
  if (document.getElementById(STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = STYLES;
  (document.head ?? document.body).append(style);
}

function paint(entry, color, title) {
  entry.row.style.setProperty(COLOR_VARIABLE, color);
  entry.row.setAttribute(COLOR_ATTRIBUTE, color);
  if (entry.distanceCell) entry.distanceCell.title = title;
}

// Fixed: red beyond the red distance, with equal bands below it. Returns how many villages fall in each band.
function applyFixed(rows, redDistance) {
  const limits = deriveBandLimits(redDistance, FIXED_STEPS);
  const counts = new Array(limits.length + 1).fill(0);
  for (const entry of rows) {
    const band = distanceBand(entry.distance, limits);
    counts[band] += 1;
    entry.row.setAttribute(BAND_ATTRIBUTE, String(band));
    paint(entry, bandColor(band, counts.length), `${entry.distance.toFixed(1)} fields (${bandLabel(band, limits, 'fields')})`);
  }
  return { mode: 'fixed', limits, counts };
}

// Relative: the closest village on the page is green, the furthest red, the rest in between by distance.
function applyRelative(rows) {
  const distances = rows.map((entry) => entry.distance);
  const min = distances.length ? Math.min(...distances) : 0;
  const max = distances.length ? Math.max(...distances) : 0;
  for (const entry of rows) {
    const position = relativePosition(entry.distance, min, max);
    entry.row.removeAttribute(BAND_ATTRIBUTE);
    paint(entry, gradientColor(position), `${entry.distance.toFixed(1)} fields (${Math.round(position * 100)}% of the way from closest to furthest)`);
  }
  return { mode: 'relative', min, max };
}

// Colours each row by its distance and returns what the legend needs.
export function applyColours(document, rows, settings) {
  writeStyles(document);
  return settings.mode === 'relative' ? applyRelative(rows) : applyFixed(rows, settings.redDistance);
}

function legendHtml(result, rowCount) {
  if (rowCount === 0) return '<li>No supporting villages.</li>';
  if (result.mode === 'relative') {
    return `<li style="background-color: ${gradientColor(0)}">Closest: <strong>${result.min.toFixed(1)}</strong> fields</li><li class="support-distance-scale" aria-hidden="true"></li><li style="background-color: ${gradientColor(1)}">Furthest: <strong>${result.max.toFixed(1)}</strong> fields</li>`;
  }
  return result.counts.map((count, band) => `<li style="background-color: ${bandColor(band, result.counts.length)}">${escapeHtml(bandLabel(band, result.limits, 'fields'))}: <strong>${count}</strong></li>`).join('');
}

// Shows the legend and colour settings above the table's form, and colours the rows.
// The panel sits outside the game's form, so pressing Enter in it can never submit "Send back" or "Withdraw".
// `summary` is plain text that follows "Support distance" on the first line, starting with its own space or colon.
export function mountSupportPanel(document, { table, rows, summary, store }) {
  if (!table) throw new Error('The support table was not found.');
  document.getElementById(PANEL_ID)?.remove();
  const panel = document.createElement('div');
  panel.id = PANEL_ID;
  panel.innerHTML = `
    <p><strong>Support distance</strong><span data-summary>${escapeHtml(summary)}</span></p>
    <ul data-legend aria-label="Colour legend"></ul>
    <form data-settings>
      <fieldset>
        <legend hidden>Colours</legend>
        <label><input type="radio" name="mode" value="relative"> Relative to this village</label>
        <label><input type="radio" name="mode" value="fixed"> Fixed distance</label>
      </fieldset>
      <span data-fixed>
        <label>Red above (fields) <input name="redDistance" inputmode="decimal" autocomplete="off"></label>
        <button type="submit" class="btn">Save</button>
        <button type="button" class="btn" data-reset>Default</button>
        <button type="button" class="btn" data-select-green title="Tick the green rows and untick the rest. Nothing is sent until you click the game's own button.">Select green</button>
      </span>
      <span data-status role="status" aria-live="polite"></span>
    </form>`;
  (table.closest('form') ?? table).before(panel);

  const input = panel.querySelector('input[name=redDistance]');
  const status = panel.querySelector('[data-status]');
  const legend = panel.querySelector('[data-legend]');
  const fixedControls = panel.querySelector('[data-fixed]');
  let settings = store.load();
  const show = () => {
    for (const radio of panel.querySelectorAll('input[name=mode]')) radio.checked = radio.value === settings.mode;
    fixedControls.hidden = settings.mode !== 'fixed';
    input.value = String(settings.redDistance);
    legend.innerHTML = legendHtml(applyColours(document, rows, settings), rows.length);
  };
  // Applies the new settings even if they cannot be stored, and says whether they were stored.
  const save = (next, message) => {
    let saved = true;
    try {
      settings = store.save(next);
      status.textContent = message;
    } catch (error) {
      settings = next;
      status.textContent = error.message;
      saved = false;
    }
    show();
    return saved;
  };
  show();

  for (const radio of panel.querySelectorAll('input[name=mode]')) {
    radio.addEventListener('change', () => save({ ...settings, mode: radio.value }, ''));
  }
  panel.querySelector('[data-settings]').addEventListener('submit', (event) => {
    event.preventDefault();
    let redDistance;
    try {
      redDistance = parseMaxDistance(input.value);
    } catch (error) {
      status.textContent = error.message;
      return;
    }
    if (save({ ...settings, redDistance }, 'Saved.')) notifyTribalWarsUI(document, 'success', 'Support distance: red distance saved.');
  });
  panel.querySelector('[data-reset]').addEventListener('click', () => save({ ...settings, redDistance: DEFAULT_RED_DISTANCE }, 'Default restored.'));
  // Green is the closest band of Fixed mode, so the button is only shown there. It only ticks the
  // game's own checkboxes: the user still clicks Send back or Withdraw.
  panel.querySelector('[data-select-green]').addEventListener('click', () => {
    const green = new Set(rows.filter((entry) => entry.row.getAttribute(BAND_ATTRIBUTE) === '0').map((entry) => entry.row));
    const ticked = tickRows(rows.map((entry) => entry.row), (row) => green.has(row));
    status.textContent = ticked === 1 ? '1 green row selected.' : `${ticked} green rows selected.`;
  });
  return panel;
}
