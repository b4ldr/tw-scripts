import { parseLastCoordinates } from './coordinates.mjs';

// Incoming commands overview: screen=overview_villages&mode=incomings, Overviews > Incoming.
export const INCOMINGS_SCREEN = 'overview_villages';
export const INCOMINGS_MODE = 'incomings';
export const INCOMINGS_TABLE_ID = 'incomings_table';

// Watchtower attack sizes, smallest first. On watchtower worlds an attack a watchtower has seen gets
// the icon graphic/command/attack_<size>.webp; the game's own labels give the troop ranges.
// The attack_small row markup is from a live page; attack_medium and attack_large are only confirmed
// as icons in the page's filter panel, so their rows are assumed to look the same (unverified in game).
export const ATTACK_SIZES = ['small', 'medium', 'large'];

// Column order on the saved page; each column is found by its sort link when possible, because those
// don't depend on the game's language.
const COLUMNS = { target: { order: 'target_name', index: 1 }, origin: { order: 'start_village_name', index: 2 }, player: { order: 'start_player_name', index: 3 }, distance: { order: 'distance', index: 4 } };

// "https://…/graphic/command/attack_small.webp?abc" → "attack_small". Null for other images.
export function commandIconName(src) {
  return String(src ?? '').match(/\/graphic\/command\/([a-z0-9_]+)\.(?:webp|png|gif)/i)?.[1].toLowerCase() ?? null;
}

// What the watchtower says about one incoming command, from its first cell and its row.
// size: 'small' | 'medium' | 'large' once a watchtower has seen it, else null.
// pending: a watchtower will see it later (the game marks it "will be detected by a Watchtower").
// noble: the command icon shows a nobleman (graphic/command/snob, as in the filter panel; unverified in a row).
// Label icons the player adds (graphic/unit/tiny/…) are ignored.
// detectionTime: the watchtower column's timer end, in Unix seconds, or null.
export function readWatchtowerIntel(row) {
  const icons = [...(row?.cells?.[0]?.querySelectorAll('img') ?? [])].map((image) => commandIconName(image.getAttribute('src'))).filter(Boolean);
  const size = ATTACK_SIZES.find((name) => icons.includes(`attack_${name}`)) ?? null;
  const endtime = Number(row?.querySelector?.('.watchtower-timer[data-endtime]')?.getAttribute('data-endtime'));
  return {
    icons,
    size,
    pending: !size && Boolean(row?.querySelector?.('.commandicon-wt')),
    noble: icons.includes('snob'),
    detectionTime: Number.isFinite(endtime) && endtime > 0 ? endtime : null,
  };
}

// 'attack', 'support' or 'other', from the command icons.
export function commandKind(icons) {
  if (icons.some((name) => name.startsWith('attack'))) return 'attack';
  if (icons.some((name) => name.startsWith('support'))) return 'support';
  return 'other';
}

const text = (element) => (element?.textContent ?? '').replace(/\s+/g, ' ').trim();

function columnIndexes(table) {
  const headers = [...(table.rows[0]?.cells ?? [])];
  return Object.fromEntries(Object.entries(COLUMNS).map(([key, { order, index }]) => {
    const found = headers.findIndex((cell) => [...cell.querySelectorAll('a[href]')].some((link) => new RegExp(`[?&;]order=${order}(?:&|$)`).test(link.getAttribute('href').replace(/\s+/g, ''))));
    return [key, found === -1 ? index : found];
  }));
}

// A village link: your own village (href village=<id>&screen=overview) or another (screen=info_village&id=<id>).
function villageLink(cell) {
  const link = cell?.querySelector('a[href]');
  if (!link) return null;
  const label = text(link);
  const coordinates = parseLastCoordinates(label);
  if (!coordinates) return null;
  const href = link.getAttribute('href');
  const id = href.match(/[?&;]id=(\d+)/)?.[1] ?? href.match(/[?&;]village=(\d+)/)?.[1] ?? '';
  return { id, label, ...coordinates };
}

function playerLink(cell) {
  const link = cell?.querySelector('a[href*="info_player"]');
  return link ? { id: link.getAttribute('href').match(/[?&;]id=(\d+)/)?.[1] ?? '', name: text(link) } : null;
}

function parseNumber(value) {
  const trimmed = String(value ?? '').trim().replace(',', '.');
  const number = Number(trimmed);
  return trimmed !== '' && Number.isFinite(number) ? number : null;
}

// Reads each command row of the incoming overview. Header and footer rows (no command checkbox or
// command link) are skipped. `kind` comes from the command icon, so support rows on the "All" tab are kept
// and can be told apart.
export function readIncomingCommands(document) {
  const table = document.getElementById(INCOMINGS_TABLE_ID);
  if (!table) throw new Error('The incoming commands table was not found. Open Overviews, Incoming.');
  const columns = columnIndexes(table);
  const commands = [];
  for (const row of table.rows) {
    const id = row.querySelector('.quickedit[data-id]')?.getAttribute('data-id') ?? row.querySelector('a[href*="screen=info_command"]')?.getAttribute('href').match(/[?&;]id=(\d+)/)?.[1];
    if (!id) continue;
    const watchtower = readWatchtowerIntel(row);
    commands.push({
      row,
      id,
      kind: commandKind(watchtower.icons),
      label: text(row.cells[0]?.querySelector('.quickedit-label') ?? row.cells[0]),
      target: villageLink(row.cells[columns.target]),
      origin: villageLink(row.cells[columns.origin]),
      player: playerLink(row.cells[columns.player]),
      distance: parseNumber(row.cells[columns.distance]?.textContent),
      watchtower,
    });
  }
  return commands;
}
