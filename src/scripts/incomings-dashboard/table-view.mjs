// Changes to the game's incoming table: category colours, hidden rows, and the optional "by village, then
// arrival" order with a header row per village and the gap since the previous attack on that village.
// Rows stay inside the game's form, so its checkboxes and buttons (Ignore, Label, Request support) still work.
import { hasTag } from '../../shared/label-tags.mjs';
import { formatNightBonus, inNightBonus } from '../../shared/night-bonus.mjs';
import { escapeHtml } from '../../shared/tribal-wars-ui.mjs';
import { villageKey } from './categories.mjs';

export const CATEGORY_ATTRIBUTE = 'data-incomings-category';
export const HIDDEN_ATTRIBUTE = 'data-incomings-hidden';
export const ORDER_ATTRIBUTE = 'data-incomings-order';
export const VILLAGE_ROW_CLASS = 'incomings-dashboard-village';
export const GAP_CLASS = 'incomings-dashboard-gap';
export const TAG_MENU_CLASS = 'incomings-dashboard-tag';
export const NIGHT_CLASS = 'incomings-dashboard-night';
const STYLE_ID = 'incomings-dashboard-rows-style';
const DAY_MS = 24 * 60 * 60 * 1000;

const pad = (value, length = 2) => String(value).padStart(length, '0');

// 213200837 → "in 2 days 11:13:20:837"; times are as the game shows them (server time).
export function formatArrival(arrivesAt) {
  if (arrivesAt === null || arrivesAt === undefined) return '?';
  const days = Math.floor(arrivesAt / DAY_MS);
  const time = arrivesAt - days * DAY_MS;
  const clock = `${pad(Math.floor(time / 3600000))}:${pad(Math.floor(time / 60000) % 60)}:${pad(Math.floor(time / 1000) % 60)}:${pad(time % 1000, 3)}`;
  const day = days === 0 ? 'today' : days === 1 ? 'tomorrow' : days === -1 ? 'yesterday' : `in ${days} days`;
  return `${day} ${clock}`;
}

// Time since the previous attack on the same village: "+80 ms", "+2.5 s", "+1:02:03".
export function formatGap(ms) {
  if (ms < 1000) return `+${ms} ms`;
  if (ms < 60000) return `+${(ms / 1000).toFixed(1)} s`;
  const seconds = Math.round(ms / 1000);
  return `+${Math.floor(seconds / 3600)}:${pad(Math.floor(seconds / 60) % 60)}:${pad(seconds % 60)}`;
}

// One colour per tagged category (automatic ones have none). !important beats the game's row styles (unverified in game).
export function writeCategoryStyles(document, categories) {
  document.getElementById(STYLE_ID)?.remove();
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = [
    ...categories.filter(({ color }) => color).map(({ id, color }) => `tr[${CATEGORY_ATTRIBUTE}="${id}"] > td { background-color: ${color} !important; }`),
    `tr[${HIDDEN_ATTRIBUTE}] { display: none !important; }`,
    `tr.${VILLAGE_ROW_CLASS} > td { background: #c1a264 !important; font-weight: bold; padding-top: 6px; }`,
    `.${GAP_CLASS} { margin-left: 6px; color: #603000; font-size: 90%; }`,
    `.${NIGHT_CLASS} { margin-left: 6px; padding: 0 4px; border-radius: 3px; background: #2b2d5c; color: #fff; font-size: 85%; }`,
    `.${TAG_MENU_CLASS} { margin-left: 4px; font-size: 90%; max-width: 110px; }`,
  ].join('\n');
  (document.head ?? document.body).append(style);
}

export function clearTableView(table) {
  for (const row of table.querySelectorAll(`tr.${VILLAGE_ROW_CLASS}`)) row.remove();
  for (const element of table.querySelectorAll(`.${GAP_CLASS}, .${TAG_MENU_CLASS}, .${NIGHT_CLASS}`)) element.remove();
  for (const row of table.querySelectorAll(`tr[${CATEGORY_ATTRIBUTE}], tr[${HIDDEN_ATTRIBUTE}]`)) {
    row.removeAttribute(CATEGORY_ATTRIBUTE);
    row.removeAttribute(HIDDEN_ATTRIBUTE);
  }
}

// Numbers each command row in the game's order the first time, so "Game order" can put them back.
export function rememberGameOrder(commands) {
  for (const [index, command] of commands.entries()) {
    if (!command.row.hasAttribute(ORDER_ATTRIBUTE)) command.row.setAttribute(ORDER_ATTRIBUTE, String(index));
  }
}

const gameOrder = (command) => Number(command.row.getAttribute(ORDER_ATTRIBUTE) ?? 0);

function compareByVillage(a, b) {
  const byVillage = (a.target?.label ?? '').localeCompare(b.target?.label ?? '', undefined, { numeric: true });
  if (byVillage) return byVillage;
  if (villageKey(a) !== villageKey(b)) return villageKey(a).localeCompare(villageKey(b));
  return (a.arrivesAt ?? Infinity) - (b.arrivesAt ?? Infinity) || gameOrder(a) - gameOrder(b);
}

// Reorders the command rows in place, just before the table's footer row.
function placeRows(rows, anchor) {
  for (const row of rows) anchor.parentNode.insertBefore(row, anchor);
}

// "Home 030 (455|515) K54 · 20 attacks · 4 shown · [SNIPE] 2 · night bonus 3 · first today 19:47:53:868"
function villageRow(document, columns, attacks, shown, categories, matches) {
  const row = document.createElement('tr');
  row.className = VILLAGE_ROW_CLASS;
  const cell = document.createElement('td');
  cell.colSpan = columns;
  const parts = [`${attacks.length} attack${attacks.length === 1 ? '' : 's'}`];
  if (shown !== attacks.length) parts.push(`${shown} shown`);
  for (const category of categories) {
    const count = attacks.filter((attack) => matches.get(attack)?.includes(category.id)).length;
    if (count) parts.push(`${category.tag ? `[${category.tag}]` : category.name.toLowerCase()} ${count}`);
  }
  parts.push(`first ${formatArrival(attacks[0].arrivesAt)}`);
  cell.innerHTML = `${escapeHtml(attacks[0].target?.label ?? '?')} <span style="font-weight:normal">· ${escapeHtml(parts.join(' · '))}</span>`;
  row.append(cell);
  if (shown === 0) row.setAttribute(HIDDEN_ATTRIBUTE, '');
  return row;
}

// Draws the table for one state of the dashboard.
// commands: every command row (from readIncomingCommands, so in the table's current order); attacks: the
// attack rows; categories: every category, the night bonus included; matches: attack → category ids;
// visible: attack → boolean.
export function renderTable(document, table, { commands, attacks, categories = [], matches, visible, sorted, arrivalColumn }) {
  clearTableView(table);
  rememberGameOrder(commands);
  if (!commands.length) return;
  const lastRow = commands.at(-1).row;
  const anchor = lastRow.nextElementSibling ?? null;
  const placeholder = document.createElement('tr');
  lastRow.parentNode.insertBefore(placeholder, anchor);

  for (const attack of attacks) {
    // Only categories you tag with colour a row; automatic ones (the night bonus) are shown by a badge instead.
    const first = (matches.get(attack) ?? []).find((id) => categories.some((category) => category.id === id && !category.automatic));
    if (first) attack.row.setAttribute(CATEGORY_ATTRIBUTE, first);
    if (!visible.get(attack)) attack.row.setAttribute(HIDDEN_ATTRIBUTE, '');
  }

  if (!sorted) {
    placeRows([...commands].sort((a, b) => gameOrder(a) - gameOrder(b)).map((command) => command.row), placeholder);
  } else {
    const columns = Math.max(...[...table.rows].map((row) => [...row.cells].reduce((sum, cell) => sum + (cell.colSpan || 1), 0)));
    const others = commands.filter((command) => !attacks.includes(command)).sort((a, b) => gameOrder(a) - gameOrder(b));
    const groups = new Map();
    for (const attack of [...attacks].sort(compareByVillage)) {
      if (!groups.has(villageKey(attack))) groups.set(villageKey(attack), []);
      groups.get(villageKey(attack)).push(attack);
    }
    for (const group of groups.values()) {
      const shown = group.filter((attack) => visible.get(attack)).length;
      placeholder.parentNode.insertBefore(villageRow(document, columns, group, shown, categories, matches), placeholder);
      let previous = null;
      for (const attack of group) {
        const cell = attack.row.cells[arrivalColumn];
        if (previous && previous.arrivesAt !== null && attack.arrivesAt !== null && cell) {
          const gap = document.createElement('span');
          gap.className = GAP_CLASS;
          gap.textContent = formatGap(attack.arrivesAt - previous.arrivesAt);
          gap.title = 'Time since the previous attack on this village';
          cell.append(gap);
        }
        previous = attack;
      }
      placeRows(group.map((attack) => attack.row), placeholder);
    }
    placeRows(others.map((command) => command.row), placeholder);
  }
  placeholder.remove();
}

// A "Tag…" menu at the end of each attack's first cell: add a category's tag, or remove one the label has.
// It has no name, so the game's form never submits it. Option values: "add:<category id>" or "remove:<id>".
export function addTagMenus(document, attacks, categories, { disabled = false } = {}) {
  const tagged = categories.filter((category) => category.tag);
  if (!tagged.length) return;
  for (const attack of attacks) {
    const menu = document.createElement('select');
    menu.className = TAG_MENU_CLASS;
    menu.setAttribute('data-command', attack.id);
    menu.setAttribute('aria-label', 'Tag this attack');
    menu.disabled = disabled;
    const options = [['', 'Tag…']];
    for (const category of tagged) {
      options.push(hasTag(attack.label, category.tag) ? [`remove:${category.id}`, `Remove [${category.tag}]`] : [`add:${category.id}`, `[${category.tag}] ${category.name}`]);
    }
    menu.innerHTML = options.map(([value, label]) => `<option value="${escapeHtml(value)}">${escapeHtml(label)}</option>`).join('');
    attack.row.cells[0]?.append(menu);
  }
}

// Marks every attack landing during your night bonus with a "night bonus" badge after its arrival
// time, whatever its categories. Returns how many were marked.
export function addNightMarks(document, attacks, night, arrivalColumn) {
  let marked = 0;
  for (const attack of attacks) {
    if (!inNightBonus(attack.arrivalTime, night)) continue;
    const cell = attack.row.cells[arrivalColumn];
    if (!cell) continue;
    const badge = document.createElement('span');
    badge.className = NIGHT_CLASS;
    badge.textContent = 'night bonus';
    badge.title = `Lands during the night bonus (${formatNightBonus(night)}, server time)`;
    cell.append(badge);
    marked += 1;
  }
  return marked;
}
