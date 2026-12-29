// Parses an opened Tribal Wars battle/scout report (screen=report&view=<id>).
// Prefers the hidden JSON the game embeds for scouted buildings and falls back to the building tables.
import { parseLastCoordinates } from './coordinates.mjs';
import { defenceBuffs, parseBuffLine } from './buffs.mjs';

function parseVillage(root, tableId) {
  const table = root.querySelector(`#${tableId}`);
  if (!table) return null;
  const anchor = table.querySelector('.village_anchor[data-id]');
  const link = anchor?.querySelector('a') ?? table.querySelector('a[href*="screen=info_village"]');
  const idFromLink = link?.getAttribute('href')?.match(/[?&]id=(\d+)/)?.[1];
  const id = anchor?.getAttribute('data-id') ?? idFromLink ?? null;
  const text = (link?.textContent ?? '').trim();
  const coordinates = parseLastCoordinates(text);
  const name = coordinates ? text.slice(0, text.lastIndexOf(`(${coordinates.coord})`)).trim() : text;
  const playerLink = table.querySelector('a[href*="screen=info_player"]');
  return {
    id: id && /^\d+$/.test(id) ? id : null,
    name,
    ...(coordinates ?? { x: null, y: null, coord: '' }),
    player: playerLink ? { id: playerLink.getAttribute('href').match(/[?&]id=(\d+)/)?.[1] ?? null, name: playerLink.textContent.trim() } : null,
  };
}

function toLevel(value) {
  const level = Number(String(value).trim());
  return Number.isInteger(level) && level >= 0 ? level : null;
}

export function parseSpyBuildings(root) {
  const hidden = root.querySelector('#attack_spy_building_data');
  if (hidden?.value) {
    try {
      const entries = JSON.parse(hidden.value);
      if (Array.isArray(entries)) {
        const buildings = {};
        for (const entry of entries) {
          const level = toLevel(entry?.level);
          if (typeof entry?.id === 'string' && level !== null) buildings[entry.id] = level;
        }
        if (Object.keys(buildings).length > 0) return buildings;
      }
    } catch {
      // fall through to the visible tables
    }
  }

  const buildings = {};
  for (const row of root.querySelectorAll('#attack_spy_buildings_left tr, #attack_spy_buildings_right tr')) {
    const image = row.querySelector('img[src*="/buildings/"]');
    const id = image?.getAttribute('src').match(/\/buildings\/(?:mid\/)?([a-z_]+?)(?:\d)?\.(?:png|webp|gif)/)?.[1];
    const cells = row.querySelectorAll('td');
    const level = toLevel(cells[cells.length - 1]?.textContent);
    if (id && level !== null) buildings[id] = level;
  }
  return Object.keys(buildings).length > 0 ? buildings : null;
}

function unitRows(root, tableId) {
  const table = root.querySelector(`#${tableId}`);
  if (!table) return null;
  return [...table.querySelectorAll('tr')].filter((row) => row.querySelector('td[class*="unit-item"]'));
}

// Unit counts of one row. A cell that is not a whole number (unverified: we expect the game to show "?" for troops
// it did not see) is left out.
function readUnitRow(row) {
  const units = {};
  for (const cell of row.querySelectorAll('td[class*="unit-item"]')) {
    const unit = [...cell.classList].find((name) => name.startsWith('unit-item-'))?.slice('unit-item-'.length);
    const count = Number(cell.textContent.trim());
    if (unit && Number.isInteger(count)) units[unit] = count;
  }
  return units;
}

// The Quantity row (the first row of unit counts) of a report's unit table.
export function parseUnitTable(root, tableId) {
  const rows = unitRows(root, tableId);
  return rows?.[0] ? readUnitRow(rows[0]) : null;
}

// The Losses row (the second row of unit counts) of a report's unit table.
export function parseUnitLosses(root, tableId) {
  const rows = unitRows(root, tableId);
  return rows?.[1] ? readUnitRow(rows[1]) : null;
}

// The attacker's morale in percent, from the heading after the luck table ("Morale: 48%"). Read by position, not by
// the English word; other languages are unverified.
export function parseReportMorale(root) {
  let element = root.querySelector('#attack_luck')?.nextElementSibling;
  while (element && element.tagName !== 'H4') element = element.nextElementSibling;
  const match = element?.textContent.match(/(\d+(?:[.,]\d+)?)\s*%/);
  return match ? Number(match[1].replace(',', '.')) : null;
}

// One side's Buffs row (a row of the side's info table whose first cell reads "Buffs:"), parsed for defence:
// { units: { spear: 5 }, wallEffectiveness }. Null when the report has no Buffs row for that side. The row's label
// and wording are English (en158); other languages are unverified.
export function parseReportBuffs(root, tableId = 'attack_info_def') {
  const table = root.querySelector(`#${tableId}`);
  if (!table) return null;
  const row = [...table.querySelectorAll('tr')].find((candidate) => candidate.closest('table') === table && /^buffs:?$/i.test(candidate.cells[0]?.textContent.trim() ?? ''));
  const cell = row?.cells[1];
  if (!cell) return null;
  const lines = [...cell.childNodes].filter((node) => node.nodeType === 3).map((node) => parseBuffLine(node.textContent));
  return defenceBuffs(lines);
}

// The rams' damage to the wall in a battle report: the "Damage by rams:" row of #attack_results, "downgraded from level
// <b>5</b> to level <b>0</b>". Null without that row. The label is English (en158); other languages are unverified.
export function parseRamDamage(root) {
  const row = [...root.querySelectorAll('#attack_results tr')].find((candidate) => /rams/i.test(candidate.querySelector('th')?.textContent ?? ''));
  const levels = [...(row?.querySelectorAll('td b') ?? [])].map((element) => Number(element.textContent.trim()));
  return levels.length === 2 && levels.every(Number.isInteger) ? { from: levels[0], to: levels[1] } : null;
}

export function getReportId(location) {
  if (!location?.search) return null;
  const id = new URLSearchParams(location.search).get('view');
  return id && /^\d+$/.test(id) ? id : null;
}

// `root` is usually the page document, but any element or parsed document containing the report works.
export function parseReport(root) {
  return {
    id: getReportId(root.location ?? root.ownerDocument?.location),
    attacker: parseVillage(root, 'attack_info_att'),
    defender: parseVillage(root, 'attack_info_def'),
    buildings: parseSpyBuildings(root),
    defenderUnits: parseUnitTable(root, 'attack_info_def_units'),
    defenderLosses: parseUnitLosses(root, 'attack_info_def_units'),
    morale: parseReportMorale(root),
    defenderBuffs: parseReportBuffs(root, 'attack_info_def'),
    ramDamage: parseRamDamage(root),
  };
}
