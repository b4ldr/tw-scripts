// Parses an opened Tribal Wars battle/scout report (screen=report&view=<id>).
// Prefers the hidden JSON the game embeds for scouted buildings and falls back to the building tables.
import { parseLastCoordinates } from './coordinates.mjs';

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

export function parseUnitTable(root, tableId) {
  const table = root.querySelector(`#${tableId}`);
  if (!table) return null;
  const rows = [...table.querySelectorAll('tr')];
  const quantityRow = rows.find((row) => row.querySelector('td[class*="unit-item"]'));
  if (!quantityRow) return null;
  const units = {};
  for (const cell of quantityRow.querySelectorAll('td[class*="unit-item"]')) {
    const unit = [...cell.classList].find((name) => name.startsWith('unit-item-'))?.slice('unit-item-'.length);
    const count = Number(cell.textContent.trim());
    if (unit && Number.isInteger(count)) units[unit] = count;
  }
  return units;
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
  };
}
