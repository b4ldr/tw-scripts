// Loads the public world settings from interface.php (get_config, get_unit_info, get_building_info)
// and caches them in local storage, so scripts can adapt to any world without hard-coding settings.
import { createJsonStore } from './json-store.mjs';

const FUNCTIONS = { config: 'get_config', units: 'get_unit_info', buildings: 'get_building_info' };
const DEFAULT_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

function convert(element) {
  const children = [...element.children];
  if (children.length === 0) {
    const text = element.textContent.trim();
    return text !== '' && Number.isFinite(Number(text)) ? Number(text) : text;
  }
  const result = {};
  for (const child of children) result[child.tagName] = convert(child);
  return result;
}

export function parseWorldXml(text, DOMParser) {
  const document = new DOMParser().parseFromString(text, 'text/xml');
  const root = document.documentElement;
  if (!root || root.tagName === 'parsererror' || root.querySelector?.('parsererror')) throw new Error('The world settings could not be read.');
  return convert(root);
}

export async function fetchWorldData(kind, { send, DOMParser, origin = '' }) {
  const func = FUNCTIONS[kind];
  if (!func) throw new Error(`Unknown world data: ${kind}.`);
  const response = await send(`${origin}/interface.php?func=${func}`, { credentials: 'same-origin' });
  if (!response.ok) throw new Error(`World settings request failed (${response.status}).`);
  return parseWorldXml(await response.text(), DOMParser);
}

export function createWorldDataLoader({ storage, world, send, DOMParser, now = () => Date.now(), maxAgeMs = DEFAULT_MAX_AGE_MS }) {
  const store = createJsonStore(storage, 'tw-scripts:world-data');
  const pending = new Map();
  async function load(kind, { refresh = false } = {}) {
    const key = `${world}:${kind}`;
    const cached = store.get(key);
    if (!refresh && cached && typeof cached.savedAt === 'number' && now() - cached.savedAt < maxAgeMs && cached.data) return cached.data;
    if (!pending.has(key)) {
      pending.set(key, fetchWorldData(kind, { send, DOMParser })
        .then((data) => { store.set(key, { savedAt: now(), data }); return data; })
        .finally(() => pending.delete(key)));
    }
    return pending.get(key);
  }
  return {
    load,
    loadAll: async (options) => {
      const [config, units, buildings] = await Promise.all([load('config', options), load('units', options), load('buildings', options)]);
      return { config, units, buildings };
    },
  };
}

// Summarizes the settings scripts most often need.
export function describeWorld({ config = {}, units = {}, buildings = {} }) {
  const game = config.game ?? {};
  return {
    speed: Number(config.speed) || 1,
    unitSpeed: Number(config.unit_speed) || 1,
    church: Number(game.church) > 0,
    archers: 'archer' in units,
    paladin: 'knight' in units,
    watchtower: 'watchtower' in buildings,
    units: Object.keys(units),
    buildings: Object.keys(buildings),
    tech: Number(game.tech) || 0,
  };
}
