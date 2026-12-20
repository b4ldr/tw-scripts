import { createJsonStore } from '../../shared/json-store.mjs';
import { isValidBandLimits } from '../../shared/distance-bands.mjs';

// 'relative' (default): closest supporting village green, furthest red. 'fixed': colour bands with the limits below.
export const MODES = ['relative', 'fixed'];

// Upper limits of the fixed colour bands, in fields: six bands from green to red.
export const DEFAULT_LIMITS = [10, 20, 40, 70, 100];

export function defaultSettings() {
  return { mode: 'relative', limits: [...DEFAULT_LIMITS] };
}

// Keeps whatever is valid in saved settings and fills in the rest from the defaults.
export function normalizeSettings(saved) {
  const defaults = defaultSettings();
  if (!saved || typeof saved !== 'object') return defaults;
  return {
    mode: MODES.includes(saved.mode) ? saved.mode : defaults.mode,
    limits: isValidBandLimits(saved.limits) ? [...saved.limits] : defaults.limits,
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
      if (!isValidBandLimits(settings.limits)) throw new Error('Invalid band limits.');
      const record = { mode: settings.mode, limits: [...settings.limits] };
      if (!store.set(key, record)) throw new Error('Could not save the settings in local storage.');
      return record;
    },
  };
}
