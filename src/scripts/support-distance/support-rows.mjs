import { fieldDistance } from '../../shared/coordinates.mjs';
import { parseVillageAnchor } from '../../shared/village-anchor.mjs';

export const TABLE_ID = 'units_home';
const DISTANCE_COLUMN = 2;

// The distance column is found by its sort link, which does not depend on the game's language.
function distanceColumn(table) {
  const headers = [...(table.rows[0]?.cells ?? [])];
  const index = headers.findIndex((cell) => cell.querySelector('a[href*="defense_order_by=distance"]'));
  return index === -1 ? DISTANCE_COLUMN : index;
}

function parseDistance(text) {
  const value = Number(String(text ?? '').trim().replace(',', '.'));
  return Number.isFinite(value) && String(text ?? '').trim() !== '' ? value : null;
}

// Reads each supporting village in the Defenses table of the rally point Troops tab.
// The distance comes from the village's coordinates when the current village is known (more precise
// than the rounded column), otherwise from the game's own distance column.
// Rows without a village link, such as "From this village" and the totals, are skipped.
export function readSupportRows(document, origin = null) {
  const table = document.getElementById(TABLE_ID);
  if (!table) throw new Error('The Defenses table was not found. Open the rally point Troops tab.');
  const column = distanceColumn(table);
  const rows = [];
  for (const row of table.rows) {
    const village = parseVillageAnchor(row);
    if (!village) continue;
    const distanceCell = row.cells[column] ?? null;
    const distance = Number.isFinite(origin?.x) && Number.isFinite(origin?.y) ? fieldDistance(origin, village) : parseDistance(distanceCell?.textContent);
    if (distance === null) continue;
    rows.push({ row, village, distance, distanceCell });
  }
  return rows;
}
