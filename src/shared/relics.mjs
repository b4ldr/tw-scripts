import { isGameScreen } from './game-page.mjs';

// Relics (worlds from June 2026). The relics page (screen=relic_system, Inventory tab) embeds the whole
// inventory as JSON in `RelicSystem.Inventory.init([...], …)`; the grid pages it in the browser only.
// Confirmed on en158 and en159 (test/fixtures/relic-planner/relic_inventory.html). See docs/tw-api.md.
export const RELICS_SCREEN = 'relic_system';
export const RELICS_MODE = 'inventory';
export const RELICS_OVERVIEW_MODE = 'overview';
export const RELIC_STAT_CAP = 20;
// The game unlocks more slots as you gain villages (readRelicSlots reads them); 10 when they can't be read.
export const MAX_RELIC_VILLAGES = 10;
const INIT_MARKER = 'RelicSystem.Inventory.init(';

// The Inventory tab is the default tab of the relics screen.
export function isRelicsPage(location) {
  if (!isGameScreen(location, RELICS_SCREEN)) return false;
  const mode = new URLSearchParams(location.search).get('mode');
  return mode === null || mode === '' || mode === RELICS_MODE;
}

// Returns the text of the first JSON array after `marker`, matching brackets outside strings.
export function extractJsonArrayAfter(text, marker) {
  const start = text.indexOf(marker);
  if (start < 0) return null;
  const open = text.indexOf('[', start + marker.length);
  if (open < 0) return null;
  let depth = 0;
  let inString = false;
  for (let index = open; index < text.length; index += 1) {
    const character = text[index];
    if (inString) {
      if (character === '\\') index += 1;
      else if (character === '"') inString = false;
    } else if (character === '"') inString = true;
    else if (character === '[') depth += 1;
    else if (character === ']') {
      depth -= 1;
      if (depth === 0) return text.slice(open, index + 1);
    }
  }
  return null;
}

const idOrNull = (value) => (value === null || value === undefined || value === '' ? null : String(value));

// One relic from the game's JSON (as in RelicSystem.Inventory.init or RelicSystem.Inventory.all_relics).
export function normaliseRelic(raw) {
  return {
    id: String(raw.id),
    name: String(raw.name ?? ''),
    type: String(raw.type ?? ''),
    quality: String(raw.quality ?? ''),
    qualityName: String(raw.quality_name ?? ''),
    qualityRank: Number(raw.quality_rank ?? 0),
    range: Number(raw.range),
    villageId: idOrNull(raw.village_id),
    equippedAt: raw.equipped_at ?? null,
    cooldown: raw.remaining_removal_cooldown ?? null,
    inactiveUntil: raw.inactive_until ?? null,
    lockedState: raw.locked_state ?? null,
    tradeOfferId: idOrNull(raw.trade_offer_id),
    mainStat: { name: String(raw.main_stat?.name ?? ''), effectType: String(raw.main_stat?.effect_type ?? '') },
    subStats: (raw.sub_stats ?? []).map((stat) => ({ id: String(stat.id), name: String(stat.name ?? ''), perfect: Boolean(stat.perfect) })),
  };
}

function scriptTexts(source) {
  if (typeof source === 'string') return [source];
  return [...source.querySelectorAll('script')].map((script) => script.textContent ?? '');
}

// `source` is the relics page as a Document or as HTML text. Throws if the inventory is not on it.
export function parseRelicInventory(source) {
  for (const text of scriptTexts(source)) {
    const json = extractJsonArrayAfter(text, INIT_MARKER);
    if (json) return JSON.parse(json).map(normaliseRelic);
  }
  throw new Error('The relic inventory was not found on this page. Open the relics page, Inventory tab.');
}

// The number of relic slots you have: the Overview tab's slots (`#relic_slots .relic-slot`, "used" when a
// relic is in it), leaving out locked ones. Null when the page has no slots. Confirmed on en158 with 10 slots,
// all used; the `locked` class of a slot not yet unlocked is unverified in a live game.
export function readRelicSlots(document) {
  const slots = [...document.querySelectorAll('#relic_slots .relic-slot')];
  if (slots.length === 0) return null;
  return slots.filter((slot) => !slot.classList.contains('locked')).length;
}

// The world's stat list: the filter's `s:<id>` options, for example s:3 → "Axeman: +x% offense and defense power".
// Ids and labels can differ per world (en158 and en159 label id 26 differently), so match on the label.
export function readRelicStatCatalogue(document) {
  const catalogue = new Map();
  for (const option of document.querySelectorAll('#inventory_filter_slot1 option')) {
    const match = String(option.value).match(/^s:(\d+)$/);
    if (match) catalogue.set(match[1], option.textContent.trim());
  }
  return catalogue;
}

// "-6% Stable Recruit Costs" → "-x% Stable Recruit Costs", the form the stat list uses.
export function statTemplate(name) {
  return String(name).trim().replace(/\d+(?:[.,]\d+)?/, 'x');
}

export function statValue(name) {
  const match = String(name).match(/\d+(?:[.,]\d+)?/);
  return match ? Number(match[0].replace(',', '.')) : 0;
}

// The relic's buffs as stat ids and values. A main stat has no id on the page: it gets the id of the
// stat with the same wording, or a `main:` key when the world's stat list has no such stat.
export function relicBuffs(relic, catalogue) {
  const byTemplate = new Map([...catalogue].map(([id, label]) => [label, id]));
  const mainTemplate = statTemplate(relic.mainStat.name);
  return [
    { id: byTemplate.get(mainTemplate) ?? `main:${mainTemplate}`, value: statValue(relic.mainStat.name), main: true, name: relic.mainStat.name },
    ...relic.subStats.map((stat) => ({ id: stat.id, value: statValue(stat.name), main: false, name: stat.name })),
  ];
}

// inactive: equipped after a conquest; gives no buff and takes no slot, but its village is occupied
//   (captured: it came with the village and goes to the inventory after 24h).
// cooldown / locked: equipped and active, but can't be removed yet (24h after equipping / loyalty below 100).
// equipped: active and movable. free: in the inventory. trade: offered in a trade, not available.
export function relicState(relic) {
  if (relic.tradeOfferId) return { state: 'trade' };
  if (relic.inactiveUntil) return { state: 'inactive', captured: !relic.equippedAt };
  if (!relic.villageId) return { state: 'free' };
  if (relic.lockedState) return { state: 'locked' };
  if (relic.cooldown) return { state: 'cooldown' };
  return { state: 'equipped' };
}
