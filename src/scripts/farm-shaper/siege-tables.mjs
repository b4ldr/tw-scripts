// Siege numbers for an undefended village (attacker wins without losses), no tech, morale 100%.
//
// Units needed to take a level-Y building down by X levels in one attack:
//   ceil((X - 0.5) * factor * 1.09^Y)
// With factor 3 this reproduces, cell for cell, the catapult table at
// https://www.attackplanner.co.uk/cats.png (levels 1-30). Because of the "- 0.5", the first level
// costs about half as much as each further level, so one level per attack uses the fewest catapults.
// With factor 2 it reproduces the commonly quoted "rams to destroy a wall" values; partial wall
// reductions are not independently verified. The in-game simulator is the authoritative source.
export const CATAPULT_FACTOR = 3;
export const RAM_FACTOR = 2;
export const LEVEL_GROWTH = 1.09;
export const MAX_BUILDING_LEVEL = 30;
export const MAX_WALL_LEVEL = 20;

function checkLevel(level, maximum, label) {
  if (!Number.isInteger(level) || level < 0 || level > maximum) throw new Error(`${label} level must be between 0 and ${maximum}.`);
}

function checkMultiplier(multiplier) {
  if (!Number.isFinite(multiplier) || multiplier <= 0) throw new Error('Damage multiplier must be a positive number.');
}

function unitsNeeded(level, levels, factor, multiplier) {
  return Math.ceil(((levels - 0.5) * factor * LEVEL_GROWTH ** level) / multiplier);
}

// Catapults needed to take a building from `from` to `to` in one attack.
export function catapultsNeeded(from, to, multiplier = 1) {
  checkLevel(from, MAX_BUILDING_LEVEL, 'Building');
  checkLevel(to, MAX_BUILDING_LEVEL, 'Target');
  checkMultiplier(multiplier);
  if (to >= from) return 0;
  return unitsNeeded(from, from - to, CATAPULT_FACTOR, multiplier);
}

// Lowest level `catapults` can reach from `from` in one attack.
export function levelAfterCatapults(from, catapults, multiplier = 1) {
  checkLevel(from, MAX_BUILDING_LEVEL, 'Building');
  checkMultiplier(multiplier);
  let level = from;
  while (level > 0 && catapultsNeeded(from, level - 1, multiplier) <= catapults) level -= 1;
  return level;
}

// Rams needed to take a wall from `wall` to `to` in one attack.
export function ramsNeeded(wall, to = 0, multiplier = 1) {
  checkLevel(wall, MAX_WALL_LEVEL, 'Wall');
  checkLevel(to, MAX_WALL_LEVEL, 'Target wall');
  checkMultiplier(multiplier);
  if (to >= wall) return 0;
  return unitsNeeded(wall, wall - to, RAM_FACTOR, multiplier);
}
