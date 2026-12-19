import { buildingName, isCatapultTarget, minimumLevel } from '../../shared/buildings.mjs';
import { MAX_BUILDING_LEVEL, MAX_WALL_LEVEL, catapultsNeeded, levelAfterCatapults, ramsNeeded } from './siege-tables.mjs';

function orderBuildings(ids, priority) {
  const rank = (id) => {
    const index = priority.indexOf(id);
    return index === -1 ? priority.length : index;
  };
  return [...ids].sort((first, second) => rank(first) - rank(second) || first.localeCompare(second));
}

// Builds the list of attacks needed to shape a farm from its scouted building levels.
// Each wave is one attack: units to send and, for catapults, the building to target.
export function createShapingPlan({ buildings, settings, buildingInfo = {}, availableUnits = null, defenderUnits = null }) {
  if (!buildings || typeof buildings !== 'object') throw new Error('No scouted buildings found in this report.');
  const warnings = [];
  const skipped = [];
  const steps = [];

  if (availableUnits && (!availableUnits.includes('ram') || !availableUnits.includes('catapult'))) {
    warnings.push('This world has no rams or catapults.');
  }
  const defenders = Object.entries(defenderUnits ?? {}).filter(([, count]) => count > 0);
  if (defenders.length > 0) {
    warnings.push(`Defending troops were seen: ${defenders.map(([unit, count]) => `${count} ${unit}`).join(', ')}. Add an escort or clear the village first.`);
  }

  const wall = buildings.wall ?? 0;
  const wallTarget = settings.targets.wall;
  let rams = 0;
  if (wallTarget === null || wallTarget === undefined) {
    if (wall > 0) skipped.push({ id: 'wall', level: wall, reason: 'Kept by settings' });
  } else if (wall > MAX_WALL_LEVEL) {
    warnings.push(`Wall level ${wall} is outside the ram table.`);
  } else {
    rams = ramsNeeded(wall, Math.min(wallTarget, wall), settings.ramMultiplier);
  }

  for (const id of orderBuildings(Object.keys(buildings), settings.priority)) {
    if (id === 'wall') continue;
    const level = buildings[id];
    const configured = settings.targets[id];
    if (!isCatapultTarget(id)) { if (level > 0) skipped.push({ id, level, reason: 'Cannot be targeted by catapults' }); continue; }
    if (configured === null || configured === undefined) { if (level > 0) skipped.push({ id, level, reason: 'Kept by settings' }); continue; }
    const target = Math.max(configured, minimumLevel(id, buildingInfo));
    if (level <= target) continue;
    if (level > MAX_BUILDING_LEVEL) { warnings.push(`${buildingName(id)} level ${level} is outside the catapult table.`); continue; }

    let from = level;
    while (from > target) {
      // Fewest catapults: one level per attack (the first level of any attack is the cheapest).
      // Fewest attacks: straight to the target, split only when a catapult limit is set.
      let to = settings.strategy === 'fewest-attacks' ? target : from - 1;
      let catapults = catapultsNeeded(from, to, settings.catapultMultiplier);
      if (settings.maxCatapultsPerAttack > 0 && catapults > settings.maxCatapultsPerAttack) {
        to = Math.max(to, levelAfterCatapults(from, settings.maxCatapultsPerAttack, settings.catapultMultiplier));
        if (to === from) {
          warnings.push(`${buildingName(id)} level ${from} needs more than ${settings.maxCatapultsPerAttack} catapults to lose a level.`);
          break;
        }
        catapults = catapultsNeeded(from, to, settings.catapultMultiplier);
      }
      steps.push({ target: id, from, to, catapults });
      from = to;
    }
  }

  const escort = Object.fromEntries(Object.entries(settings.escort ?? {}).filter(([unit, count]) => count > 0 && (!availableUnits || availableUnits.includes(unit))));
  const waves = steps.map((step) => ({ ...step, units: { ...escort, catapult: step.catapults } }));
  if (rams > 0) {
    if (settings.ramsWithFirstCatapults && waves.length > 0) {
      waves[0].units.ram = rams;
      waves[0].wall = { from: wall, to: wallTarget };
    } else {
      waves.unshift({ target: null, from: wall, to: wallTarget, catapults: 0, wall: { from: wall, to: wallTarget }, units: { ...escort, ram: rams } });
    }
  }

  const totals = {};
  for (const wave of waves) for (const [unit, count] of Object.entries(wave.units)) totals[unit] = (totals[unit] ?? 0) + count;
  return { waves, skipped, warnings, totals };
}
