// A battle simulator fitted to the game's own simulator (en158, December 2026). See docs/battle-formula.md for the
// formula and the runs it was fitted to. Unit stats, luck, morale, the night bonus and the defender's buffs (per-unit
// defence, a defence flag and wall effectiveness).
// `unitStats` is the parsed `get_unit_info` (shared/world-config.mjs): { spear: { attack, defense, defense_cavalry, defense_archer } }.

// Which attack each unit counts as. Archer units are unverified: the fitted world has no archers.
export const UNIT_TYPES = {
  spear: 'infantry', sword: 'infantry', axe: 'infantry', archer: 'archer', spy: 'infantry',
  light: 'cavalry', marcher: 'archer', heavy: 'cavalry', ram: 'infantry', catapult: 'infantry',
  knight: 'cavalry', snob: 'infantry', militia: 'infantry',
};

// The village's own defence by wall level in battle, measured against empty villages at these levels. Levels in
// between are interpolated (estimated). It is not the 20 + 50 × level that community guides give.
export const LUCK_RANGE = { min: -25, max: 25 };
export const MORALE_RANGE = { min: 1, max: 100 };

export const WALL_BASE_DEFENCE = { 0: 20, 1: 96, 5: 336, 10: 456, 15: 498, 20: 503 };

const WALL_FACTOR = 1.037;
const RAM_FACTOR = 1.09;
const LOSS_EXPONENT = 1.5;

const round = (value) => Math.floor(value + 0.5);

export function wallBaseDefence(level) {
  const levels = Object.keys(WALL_BASE_DEFENCE).map(Number).sort((a, b) => a - b);
  if (level in WALL_BASE_DEFENCE) return WALL_BASE_DEFENCE[level];
  const top = levels[levels.length - 1];
  if (level >= top) return WALL_BASE_DEFENCE[top];
  const lower = levels.filter((value) => value < level).pop();
  const upper = levels.find((value) => value > level);
  return WALL_BASE_DEFENCE[lower] + ((WALL_BASE_DEFENCE[upper] - WALL_BASE_DEFENCE[lower]) * (level - lower)) / (upper - lower);
}

// How many wall levels the rams are worth against a wall of this level.
export function ramPower(rams, wall) {
  return rams > 0 ? rams / (4 * RAM_FACTOR ** wall) : 0;
}

// The wall level the battle is fought at: rams lower it, but never below half (rounded down).
export function wallInBattle(wall, rams) {
  if (!(rams > 0)) return wall;
  return Math.max(wall - round(ramPower(rams, wall)), Math.floor(wall / 2));
}

function statsOf(unitStats, unit) {
  const stats = unitStats?.[unit];
  if (!stats) throw new Error(`No battle stats for unit "${unit}".`);
  return stats;
}

function attackByType(attacker, unitStats) {
  const totals = { infantry: 0, cavalry: 0, archer: 0 };
  for (const [unit, count] of Object.entries(attacker)) {
    if (!(count > 0)) continue;
    const type = UNIT_TYPES[unit];
    if (!type) throw new Error(`Unknown unit "${unit}".`);
    totals[type] += count * Number(statsOf(unitStats, unit).attack || 0);
  }
  return totals;
}

function luckPercent(luck) {
  const value = Number(luck) || 0;
  return Math.max(LUCK_RANGE.min, Math.min(LUCK_RANGE.max, value));
}

function moralePercent(morale) {
  const value = Number(morale);
  return Number.isFinite(value) ? Math.max(MORALE_RANGE.min, Math.min(MORALE_RANGE.max, value)) : MORALE_RANGE.max;
}

// The defender's buffs, all in percent: `units` gives each unit's defence bonus ({ spear: 43 } = ×1.43, every
// defence type), `flag` a defence flag and `wallEffectiveness` the wall effectiveness bonus.
function defenderBuffs({ units = {}, flag = 0, wallEffectiveness = 0 } = {}) {
  const percent = (value, name) => {
    const number = Number(value) || 0;
    if (number < -100) throw new Error(`The ${name} bonus can't be below -100%.`);
    return number / 100;
  };
  return {
    unit: (unit) => 1 + percent(units[unit], `${unit} defence`),
    flag: 1 + percent(flag, 'flag'),
    wallEffectiveness: percent(wallEffectiveness, 'wall effectiveness'),
  };
}

function withLosses(units, ratio) {
  return Object.fromEntries(Object.entries(units).map(([unit, count]) => [unit, Math.min(count, round(count * ratio))]));
}

// One attack. Returns the winner, the losses on each side, the wall in battle and the wall after the battle
// (only known when the attacker loses: a win clears the village, which is all Nukes to Clear needs).
// `luck` (percent, -25 to 25) and `morale` (percent, up to 100) scale the attack: attack × morale × (1 + luck).
// Neither changes the rams' effect on the wall.
// nightFactor multiplies the whole defence (the world's night.def_factor, usually 2); 1 outside the night bonus.
// Unverified: not fitted to simulator runs, it follows the game's description of the bonus.
// `buffs` are the defender's (see defenderBuffs). The flag and the unit buffs boost the troops; wall effectiveness
// scales the wall's bonus. None of them changes the rams.
export function simulateBattle(attacker, defender, { wall = 0, luck = 0, morale = 100, nightFactor = 1, buffs, unitStats }) {
  const buff = defenderBuffs(buffs);
  if (!(Number(nightFactor) >= 1)) throw new Error('The night factor must be 1 or more.');
  const level = Math.max(0, Math.min(20, Math.trunc(Number(wall) || 0)));
  const rams = attacker.ram ?? 0;
  const byType = attackByType(attacker, unitStats);
  const baseAttack = byType.infantry + byType.cavalry + byType.archer;
  const attack = baseAttack * (moralePercent(morale) / 100) * (1 + luckPercent(luck) / 100);
  const battleWall = wallInBattle(level, rams);
  let troops = 0;
  if (baseAttack > 0) {
    // Each defender's defence is weighted by the attack's mix of types (luck doesn't change the mix).
    for (const [unit, count] of Object.entries(defender)) {
      if (!(count > 0)) continue;
      const stats = statsOf(unitStats, unit);
      const weighted = Number(stats.defense || 0) * byType.infantry + Number(stats.defense_cavalry || 0) * byType.cavalry + Number(stats.defense_archer || 0) * byType.archer;
      troops += (count * weighted * buff.unit(unit)) / baseAttack;
    }
  }
  // Wall effectiveness e: the troops get the wall's bonus scaled by (1 + e), its base defence gets the whole factor
  // times (1 + e). With e = 0 this is (troops + base) × 1.037^wall. Fitted to the wall-effectiveness-* cases.
  const factor = WALL_FACTOR ** battleWall;
  const defence = (troops * buff.flag * (1 + (factor - 1) * (1 + buff.wallEffectiveness)) + wallBaseDefence(battleWall) * factor * (1 + buff.wallEffectiveness)) * Number(nightFactor);
  if (attack > defence) {
    const ratio = (defence / attack) ** LOSS_EXPONENT;
    return { winner: 'attacker', attack, defence, wallInBattle: battleWall, wallAfter: null, losses: { attacker: withLosses(attacker, ratio), defender: { ...defender } } };
  }
  const ratio = attack > 0 ? (attack / defence) ** LOSS_EXPONENT : 0;
  const wallAfter = rams > 0 ? Math.max(0, level - round(ramPower(rams, level) * ratio)) : level;
  return { winner: 'defender', attack, defence, wallInBattle: battleWall, wallAfter, losses: { attacker: { ...attacker }, defender: withLosses(defender, ratio) } };
}

function survivors(units, losses) {
  return Object.fromEntries(Object.entries(units).map(([unit, count]) => [unit, count - (losses[unit] ?? 0)]).filter(([, count]) => count > 0));
}

// Sends the same nuke again and again at the survivors, with the wall each attack leaves (or the wall rebuilt to its
// starting level when `rebuildWall` is set), until a nuke wins. Every nuke has the same `luck` and `morale`. `result` is 'cleared', 'stuck' (a nuke kills
// nobody and leaves the wall as it was, so more of the same never clears it) or 'limit' (still standing after `limit`).
export function nukesToClear(defender, nuke, { wall = 0, luck = 0, morale = 100, nightFactor = 1, buffs, unitStats, rebuildWall = false, limit = 50 }) {
  const rounds = [];
  let troops = Object.fromEntries(Object.entries(defender).filter(([, count]) => count > 0));
  let level = wall;
  while (rounds.length < limit) {
    const battle = simulateBattle(nuke, troops, { wall: level, luck, morale, nightFactor, buffs, unitStats });
    const left = battle.winner === 'attacker' ? {} : survivors(troops, battle.losses.defender);
    rounds.push({ nuke: rounds.length + 1, winner: battle.winner, wallBefore: level, wallInBattle: battle.wallInBattle, wallAfter: battle.wallAfter, before: troops, losses: battle.losses, after: left });
    if (battle.winner === 'attacker') return { result: 'cleared', clearedBy: rounds.length, rounds };
    const killed = Object.values(battle.losses.defender).some((count) => count > 0);
    if (!killed && (rebuildWall || battle.wallAfter === level)) return { result: 'stuck', clearedBy: null, rounds };
    troops = left;
    level = rebuildWall ? wall : battle.wallAfter;
  }
  return { result: 'limit', clearedBy: null, rounds };
}
