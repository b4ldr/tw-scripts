import { createJsonStore } from './json-store.mjs';

// The world's night bonus, from interface.php?func=get_config (load it with world-config.mjs):
//   <night><active>1</active><start_hour>0</start_hour><end_hour>8</end_hour><def_factor>2</def_factor></night>
// The field names are the public world settings as documented, not yet checked against a saved config
// (unverified). Hours are server time, as are the arrival times on the incoming overview.
const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

const hour = (value) => {
  const number = Number(value);
  return Number.isInteger(number) && number >= 0 && number <= 24 ? number : null;
};

// { active: true, startHour, endHour, defenceFactor } or { active: false } when the world has none.
export function readNightBonus(config) {
  const night = config?.night;
  const startHour = hour(night?.start_hour);
  const endHour = hour(night?.end_hour);
  if (Number(night?.active) !== 1 || startHour === null || endHour === null || startHour % 24 === endHour % 24) return { active: false };
  return { active: true, startHour, endHour, defenceFactor: Number(night.def_factor) || null };
}

// True when a clock time (ms after midnight, any day) falls in [start, end); the window may run past midnight.
export function inNightBonus(arrivalTime, night) {
  if (!night?.active || arrivalTime === null || arrivalTime === undefined) return false;
  const time = ((arrivalTime % DAY_MS) + DAY_MS) % DAY_MS;
  const start = (night.startHour % 24) * HOUR_MS;
  const end = (night.endHour % 24) * HOUR_MS;
  return start < end ? time >= start && time < end : time >= start || time < end;
}

// "00:00–08:00", or "none".
export function formatNightBonus(night) {
  if (!night?.active) return 'none';
  const pad = (value) => `${String(value % 24).padStart(2, '0')}:00`;
  return `${pad(night.startHour)}–${pad(night.endHour)}`;
}

// Your own night bonus, where the world lets each player choose it: the game settings page
// (screen=settings&mode=settings) has a "Night Bonus" table with the starting hour in select#night_interval
// and the window after it, "Server Time (Time Frame: 02:00-10:00)". Markup from a live page (en158).
export const NIGHT_SETTINGS_SCREEN = 'settings';
export const NIGHT_SETTINGS_MODE = 'settings';
// Used only if the time frame text can't be read; 8 hours is the length seen on en158 (unverified elsewhere).
const DEFAULT_NIGHT_HOURS = 8;

// { active: true, startHour, endHour, source: 'player' } from the settings page, or null when it has no
// night bonus choice (for example a world where the night bonus is the same for everyone).
export function parseNightBonusSettings(document) {
  const select = document?.getElementById?.('night_interval');
  if (!select) return null;
  const startHour = hour((select.querySelector('option[selected]') ?? select.querySelector('option:checked'))?.getAttribute('value') ?? select.value);
  if (startHour === null) return null;
  const frame = (select.closest('td')?.textContent ?? '').match(/(\d{1,2}):00\s*-\s*(\d{1,2}):00/);
  const endHour = frame && Number(frame[1]) === startHour % 24 && hour(frame[2]) !== null ? hour(frame[2]) : (startHour + DEFAULT_NIGHT_HOURS) % 24;
  return { active: true, startHour, endHour, source: 'player' };
}

// Loads the night bonus that applies to you, once per maxAgeMs per world: your own setting from the settings
// page if the world has one, else the world's (from get_config, via loadConfig). One page request at most.
export function createNightBonusLoader({ storage, world, send, DOMParser, settingsUrl, loadConfig, now = () => Date.now(), maxAgeMs = 12 * 60 * 60 * 1000 }) {
  const store = createJsonStore(storage, 'tw-scripts:night-bonus');
  return {
    async load({ refresh = false } = {}) {
      const cached = store.get(world);
      if (!refresh && cached?.night && typeof cached.savedAt === 'number' && now() - cached.savedAt < maxAgeMs) return cached.night;
      const response = await send(settingsUrl, { credentials: 'same-origin' });
      if (!response.ok) throw new Error(`Settings page request failed (${response.status}).`);
      const page = new DOMParser().parseFromString(await response.text(), 'text/html');
      const night = parseNightBonusSettings(page) ?? { ...readNightBonus(await loadConfig()), source: 'world' };
      store.set(world, { savedAt: now(), night });
      return night;
    },
  };
}
