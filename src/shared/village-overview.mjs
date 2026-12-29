import { defenceBuffs, parseBuffLine } from './buffs.mjs';

// Reads the village overview (screen=overview). Its Units widget lists the troops by group: `all` (in the village:
// own and support), `home` (own, at home), `support` (other players' and your other villages' support), `away`
// (outwards) and `moving` (in transit), as `VillageOverview.unit_groups` names them. The markup is from a page saved on
// en158 (test/fixtures/shared/village-overview.html); reading it has not been tried in a live game yet (unverified).
export const VILLAGE_OVERVIEW_SCREEN = 'overview';
export const UNIT_GROUPS = ['all', 'home', 'support', 'away', 'moving'];

export function readVillageUnits(document, group = 'all') {
  if (!UNIT_GROUPS.includes(group)) throw new Error(`Unknown unit group "${group}".`);
  const table = document.querySelector('#unit_overview_table');
  if (!table) return null;
  const units = {};
  for (const cell of table.querySelectorAll(`tr.${group}_unit strong[data-count]`)) {
    const count = Number(cell.textContent.trim());
    if (Number.isInteger(count)) units[cell.getAttribute('data-count')] = (units[cell.getAttribute('data-count')] ?? 0) + count;
  }
  return units;
}

// The defence buffs in the Active effects widget (#show_effects): per-unit defence (from the unit icon and the line's
// wording) and wall effectiveness. Null when the widget isn't on the page. Unverified in a live game.
export function readVillageBuffs(document) {
  const widget = document.getElementById('show_effects');
  if (!widget) return null;
  const lines = [...widget.querySelectorAll('td.village_overview_effect')].map((cell) => {
    const unit = cell.querySelector('img')?.getAttribute('src')?.match(/\/unit\/unit_([a-z]+)\./)?.[1] ?? null;
    return parseBuffLine(cell.textContent, unit);
  });
  return defenceBuffs(lines);
}
