// Village buffs as the game words them, for example "Spear fighter: +30% defense power" or "+9% Wall effectiveness"
// (the village overview's Active effects, a report's Buffs row). Only the English wording is known (en158);
// other languages are unverified and their lines are skipped.

// Unit names as the game writes them in buff lines. The overview has an icon per line too (graphic/unit/unit_<id>).
export const BUFF_UNIT_NAMES = {
  'spear fighter': 'spear', swordsman: 'sword', axeman: 'axe', archer: 'archer', scout: 'spy',
  'light cavalry': 'light', 'mounted archer': 'marcher', 'heavy cavalry': 'heavy', ram: 'ram', catapult: 'catapult',
  paladin: 'knight', nobleman: 'snob', militia: 'militia',
};

const UNIT_LINE = /^(.+?):\s*([+-]\d+(?:[.,]\d+)?)\s*%\s+(offense and defense|defense|offense|attack) power$/i;
const WALL_LINE = /^([+-]\d+(?:[.,]\d+)?)\s*%\s+wall effectiveness$/i;
const number = (text) => Number(text.replace(',', '.'));

// One line: { unit, defence, attack } in percent, { wallEffectiveness } in percent, or null for anything else.
// `unit` may be given (the overview's icon); otherwise it comes from the name before the colon.
export function parseBuffLine(text, unit = null) {
  const line = String(text ?? '').replace(/\s+/g, ' ').trim();
  const wall = line.match(WALL_LINE);
  if (wall) return { wallEffectiveness: number(wall[1]) };
  const match = line.match(UNIT_LINE);
  const id = unit ?? BUFF_UNIT_NAMES[match?.[1].toLowerCase()];
  if (!match || !id) return null;
  const value = number(match[2]);
  const kind = match[3].toLowerCase();
  return { unit: id, defence: kind === 'offense and defense' || kind === 'defense' ? value : 0, attack: kind === 'defense' ? 0 : value };
}

// The defender's buffs from parsed lines, in the shape battle-sim takes: { units: { spear: 43 }, wallEffectiveness }.
// Separate lines for one unit multiply (+10% and +30% make +43%, as the game's unit page shows); the game has
// already added up the sources of a single line.
export function defenceBuffs(lines) {
  const factors = {};
  let wallEffectiveness = 0;
  for (const line of lines) {
    if (!line) continue;
    if ('wallEffectiveness' in line) wallEffectiveness += line.wallEffectiveness;
    else if (line.defence) factors[line.unit] = (factors[line.unit] ?? 1) * (1 + line.defence / 100);
  }
  const units = Object.fromEntries(Object.entries(factors).map(([unit, factor]) => [unit, Math.round((factor - 1) * 10000) / 100]));
  return { units, wallEffectiveness };
}
