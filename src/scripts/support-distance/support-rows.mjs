import { fieldDistance, parseLastCoordinates } from '../../shared/coordinates.mjs';
import { parseVillageAnchor } from '../../shared/village-anchor.mjs';

// Rally point Troops tab: support this village has received, in the Defenses table.
export const TABLE_ID = 'units_home';
// Support overview (overview_villages, mode=units, type=away_detail): support your villages have sent.
export const OVERVIEW_TABLE_ID = 'units_table';
const DISTANCE_COLUMN = 2;
const OVERVIEW_DISTANCE_COLUMN = 1;

// The distance column is found by its sort link, which does not depend on the game's language.
function distanceColumn(table) {
  const headers = [...(table.rows[0]?.cells ?? [])];
  const index = headers.findIndex((cell) => cell.querySelector('a[href*="defense_order_by=distance"]'));
  return index === -1 ? DISTANCE_COLUMN : index;
}

function parseDistance(text) {
  const trimmed = String(text ?? '').trim().replace(',', '.');
  const value = Number(trimmed);
  return trimmed !== '' && Number.isFinite(value) ? value : null;
}

function hasCoordinates(origin) {
  return Number.isFinite(origin?.x) && Number.isFinite(origin?.y);
}

// From coordinates when both villages are known (more precise than the game's rounded column),
// otherwise from the game's distance column.
function supportRow(row, origin, distanceCell) {
  const village = parseVillageAnchor(row);
  if (!village) return null;
  const distance = hasCoordinates(origin) ? fieldDistance(origin, village) : parseDistance(distanceCell?.textContent);
  return distance === null ? null : { row, village, origin, distance, distanceCell };
}

// Reads each supporting village in the Defenses table of the rally point Troops tab, measured from
// the current village. Rows without a village link, such as "From this village" and the totals, are skipped.
export function readSupportRows(document, origin = null) {
  const table = document.getElementById(TABLE_ID);
  if (!table) throw new Error('The Defenses table was not found. Open the rally point Troops tab.');
  const column = distanceColumn(table);
  return [...table.rows].map((row) => supportRow(row, origin, row.cells[column] ?? null)).filter(Boolean);
}

// Reads the support overview: each of your villages has a header row (tr.units_away, with its name
// and coordinates), followed by one row per village its troops are supporting. Each support is measured
// from its own group's village. Header and footer rows are skipped.
export function readOverviewSupportRows(document) {
  const table = document.getElementById(OVERVIEW_TABLE_ID);
  if (!table) throw new Error('The support table was not found. Open Overviews, Troops, Support.');
  const rows = [];
  let origin = null;
  for (const row of table.rows) {
    if (row.classList.contains('units_away')) {
      const coordinates = parseLastCoordinates(row.cells[0]?.textContent);
      origin = coordinates ? { ...coordinates, label: row.cells[0].textContent.replace(/\s+/g, ' ').trim() } : null;
      continue;
    }
    const entry = supportRow(row, origin, row.cells[OVERVIEW_DISTANCE_COLUMN] ?? null);
    if (entry) rows.push(entry);
  }
  return rows;
}
