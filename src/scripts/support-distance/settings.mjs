import { createJsonStore } from '../../shared/json-store.mjs';
import { isValidMaxDistance } from '../../shared/distance-bands.mjs';

// 'relative' (default): closest supporting village green, furthest red.
// 'fixed': red beyond `redDistance` fields, with bands in between derived from it.
export const MODES = ['relative', 'fixed'];

export const DEFAULT_RED_DISTANCE = 100;
// Equal bands below the red distance: 5 gives six colours, green to red.
export const FIXED_STEPS = 5;

export function defaultSettings() {
  return { mode: 'relative', redDistance: DEFAULT_RED_DISTANCE };
}

// Keeps whatever is valid in saved settings and fills in the rest from the defaults.
export function normalizeSettings(saved) {
  const defaults = defaultSettings();
  if (!saved || typeof saved !== 'object') return defaults;
  return {
    mode: MODES.includes(saved.mode) ? saved.mode : defaults.mode,
    redDistance: isValidMaxDistance(saved.redDistance) ? saved.redDistance : defaults.redDistance,
  };
}

// Settings are saved per world, because world sizes and play styles differ.
export function createSettingsStore(storage, world) {
  const store = createJsonStore(storage, 'support-distance');
  const key = `${world}:settings`;
  return {
    load: () => normalizeSettings(store.get(key)),
    save(settings) {
      if (!MODES.includes(settings?.mode)) throw new Error('Invalid colour mode.');
      if (!isValidMaxDistance(settings.redDistance)) throw new Error('Invalid red distance.');
      const record = { mode: settings.mode, redDistance: settings.redDistance };
      if (!store.set(key, record)) throw new Error('Could not save the settings in local storage.');
      return record;
    },
  };
}
