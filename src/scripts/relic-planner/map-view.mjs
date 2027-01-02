import { fieldsInRange } from '../../shared/map-overlay.mjs';
import { escapeHtml } from '../../shared/tribal-wars-ui.mjs';
import { actionCell, relicsPageLink, villageLabel, villageLink } from './table-view.mjs';

const GREY = [110, 110, 110];
const FALLBACK = [200, 60, 40];

// What the map shows: each planned relic (numbered, in its quality's colour from TWMap.relics.quality_info)
// and each active relic staying put (grey), with the fields it covers.
export function mapMarks(plan, qualityInfo = {}) {
  const colour = (relic) => qualityInfo[relic.quality]?.color ?? FALLBACK;
  const planned = plan.rows.filter((row) => row.host?.x !== undefined).map((row, index) => ({
    number: index + 1, x: row.host.x, y: row.host.y, range: row.relic.range, colour: colour(row.relic), planned: true, row,
  }));
  const fixed = plan.fixed.filter(({ state, host }) => state !== 'inactive' && host?.x !== undefined).map(({ relic, host }) => ({
    number: null, x: host.x, y: host.y, range: relic.range, colour: GREY, planned: false, relic,
  }));
  return [...fixed, ...planned];
}

const rgba = ([r, g, b], alpha) => `rgba(${r}, ${g}, ${b}, ${alpha})`;

// Draws the marks that touch one sector: shaded fields in range (overlaps get darker), then a frame and the
// number on each host village.
export function drawMarks(context, marks, { sector, field, toPixel }) {
  const [width, height] = field;
  const touches = ({ x, y, range }) => x + range >= sector.x && x - range < sector.x + sector.size && y + range >= sector.y && y - range < sector.y + sector.size;
  const visible = marks.filter(touches);
  for (const mark of visible) {
    context.fillStyle = rgba(mark.colour, mark.planned ? 0.28 : 0.18);
    for (const { x, y } of fieldsInRange(mark, mark.range)) {
      const [left, top] = toPixel(x, y);
      context.fillRect(left, top, width, height);
    }
  }
  for (const mark of visible) {
    const [left, top] = toPixel(mark.x, mark.y);
    context.strokeStyle = rgba(mark.colour, 1);
    context.lineWidth = mark.planned ? 3 : 2;
    context.strokeRect(left + 1, top + 1, width - 2, height - 2);
    if (mark.number !== null) {
      context.fillStyle = rgba(mark.colour, 1);
      context.fillRect(left, top, 18, 16);
      context.fillStyle = '#fff';
      context.font = 'bold 12px sans-serif';
      context.textBaseline = 'top';
      context.fillText(String(mark.number), left + 3, top + 2);
    }
  }
}

// A small link after a village that centres the map on it.
const centreLink = (village) => (village?.x === undefined ? '' : ` <a href="#" class="rp-centre" data-focus="${village.x}|${village.y}" title="Centre the map on ${escapeHtml(villageLabel(village))}">⌖</a>`);

// The legend under the panel: each numbered change with its village (a link to the village, and ⌖ to centre
// the map on it) and the Open ↗ link (relics page of that village; the quickbar link there opens the game's confirmation).
export function renderMapLegend(plan, marks, { location, extraWarnings = [] }) {
  const warnings = [...extraWarnings, ...plan.warnings];
  const planned = marks.filter((mark) => mark.planned);
  const items = planned.map(({ number, row, colour }) => `<li data-relic="${escapeHtml(row.relic.id)}">
      <span class="rp-swatch" style="background: ${rgba(colour, 1)}">${number}</span>
      <strong class="relic-quality-${escapeHtml(row.relic.quality)}">${escapeHtml(row.relic.name)}</strong> in
      ${villageLink(location, row.host)}${centreLink(row.host)}:
      ${actionCell(location, row)}${row.action === 'keep' ? '' : ` ${relicsPageLink(location, row.host, 'Open ↗', `Open the relics page in ${villageLabel(row.host)}, then click the quickbar link there to equip ${row.relic.name}`, { type: 'equip', relicId: row.relic.id })}`}
    </li>`).join('');
  const removed = plan.removed.map(({ relic, host }) => `<li>${escapeHtml(relic.name)} from ${villageLink(location, host)}${centreLink(host)}${host?.id ? ` ${relicsPageLink(location, host, 'Open ↗', `Open the relics page in ${villageLabel(host)}, then click the quickbar link there to remove ${relic.name}`, { type: 'remove', relicId: relic.id })}` : ''}</li>`).join('');
  const greys = marks.length - planned.length;
  return `
    ${warnings.length ? `<ul class="rp-warnings" data-warnings>${warnings.map((warning) => `<li>${escapeHtml(warning)}</li>`).join('')}</ul>` : ''}
    <p data-summary>Target villages: <strong>${plan.summary.targets}</strong>. With a buff for this goal: <strong>${plan.summary.before.covered}</strong> now, <strong>${plan.summary.after.covered}</strong> with this plan. Relic slots: ${plan.slots.fixed} staying put, ${plan.slots.planned} planned, ${plan.slots.max} in all.</p>
    ${removed ? `<h4>Remove first</h4><ul data-removed>${removed}</ul>` : ''}
    ${items ? `<h4>On the map</h4><ol class="rp-legend" data-legend>${items}</ol>` : '<p data-empty>No relic placement improves this goal.</p>'}
    <p class="rp-note">Shaded fields are each relic's range; darker where ranges overlap.${greys ? ` Grey: ${greys} relics staying put.` : ''} ⌖ centres the map on a village. For the full tables, run the script on the relics page.</p>`;
}
