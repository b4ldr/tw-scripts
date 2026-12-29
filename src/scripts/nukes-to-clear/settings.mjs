import { createJsonStore } from '../../shared/json-store.mjs';

export const DEFAULT_NUKE = { axe: 6000, light: 3000, ram: 300 };
// Five digits per unit keeps the nuke boxes small.
export const NUKE_MAX = 99999;

// Units a nuke can hold on this world: those with attack (scouts, militia and the like add nothing).
export function nukeUnits(unitStats) {
  return Object.keys(unitStats).filter((unit) => Number(unitStats[unit]?.attack) > 0);
}

export function normaliseNuke(nuke, unitStats) {
  const allowed = nukeUnits(unitStats);
  const result = {};
  for (const unit of allowed) {
    const count = Math.trunc(Number(nuke?.[unit]));
    if (count > 0) result[unit] = Math.min(count, NUKE_MAX);
  }
  return result;
}

// The nuke is saved per world in this browser.
export function createNukeSettings(storage, world) {
  const store = createJsonStore(storage, 'tw-scripts:nukes-to-clear');
  const key = `${world}:nuke`;
  return {
    load(unitStats) {
      const saved = normaliseNuke(store.get(key), unitStats);
      return Object.keys(saved).length ? saved : normaliseNuke(DEFAULT_NUKE, unitStats);
    },
    save(nuke, unitStats) {
      return store.set(key, normaliseNuke(nuke, unitStats));
    },
  };
}
