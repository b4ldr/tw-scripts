import { BUILDINGS, RESOURCE_BUILDINGS, isCatapultTarget, minimumLevel } from '../../shared/buildings.mjs';

// Buildings that are never shaped by default: the resource pits and the warehouse keep farms profitable.
export const KEEP_BY_DEFAULT = [...RESOURCE_BUILDINGS, 'storage'];

// Order in which catapult attacks are planned. Anything not listed comes afterwards.
export const DEFAULT_PRIORITY = ['barracks', 'stable', 'garage', 'smith', 'snob', 'market', 'statue', 'watchtower', 'church', 'place', 'main', 'farm'];

// 'fewest-catapults' sends one level per attack; 'fewest-attacks' takes each building to its target at once.
export const STRATEGIES = ['fewest-catapults', 'fewest-attacks'];

export function defaultSettings(buildingInfo = {}) {
  const targets = {};
  for (const id of Object.keys(BUILDINGS)) {
    if (id === 'wall') targets[id] = 0;
    else if (!isCatapultTarget(id) || KEEP_BY_DEFAULT.includes(id)) targets[id] = null;
    else targets[id] = minimumLevel(id, buildingInfo);
  }
  return {
    version: 1,
    targets,
    priority: [...DEFAULT_PRIORITY],
    escort: {},
    strategy: 'fewest-catapults',
    catapultMultiplier: 1,
    ramMultiplier: 1,
    maxCatapultsPerAttack: 0,
    ramsWithFirstCatapults: true,
  };
}

function positiveNumber(value, fallback) {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? number : fallback;
}

function nonNegativeInteger(value, fallback) {
  const number = Number(value);
  return Number.isInteger(number) && number >= 0 ? number : fallback;
}

// Merges saved settings over the defaults, discarding anything malformed.
export function normalizeSettings(saved, buildingInfo = {}) {
  const defaults = defaultSettings(buildingInfo);
  if (!saved || typeof saved !== 'object') return defaults;
  const targets = { ...defaults.targets };
  for (const [id, level] of Object.entries(saved.targets ?? {})) {
    if (level === null) targets[id] = null;
    else if (Number.isInteger(level) && level >= 0) targets[id] = Math.max(level, minimumLevel(id, buildingInfo));
  }
  const escort = {};
  for (const [unit, count] of Object.entries(saved.escort ?? {})) {
    if (/^[a-z_]+$/.test(unit) && Number.isInteger(count) && count > 0) escort[unit] = count;
  }
  return {
    version: 1,
    targets,
    priority: Array.isArray(saved.priority) && saved.priority.every((id) => typeof id === 'string') ? [...new Set(saved.priority)] : defaults.priority,
    escort,
    strategy: STRATEGIES.includes(saved.strategy) ? saved.strategy : defaults.strategy,
    catapultMultiplier: positiveNumber(saved.catapultMultiplier, 1),
    ramMultiplier: positiveNumber(saved.ramMultiplier, 1),
    maxCatapultsPerAttack: nonNegativeInteger(saved.maxCatapultsPerAttack, 0),
    ramsWithFirstCatapults: saved.ramsWithFirstCatapults !== false,
  };
}
