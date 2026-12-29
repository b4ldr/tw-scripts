import { gameRelicSystem } from './game-globals.mjs';
import { normaliseRelic } from './relics.mjs';

// Equipping and removing relics through the game's own controls on the relics page (Inventory tab).
// Seen in the game's RelicSystem.js (en158, 2026-12): both act on the current village and show the
// game's own confirmation box, which sends the request only when you confirm it:
//   equip:  RelicSystem.Inventory.RelicDetailsPanel.equipRelicClick(relicId) → POST ajaxaction=equip_relic, relic_id
//   remove: RelicSelect.confirmRemoveRelic(RelicSystem.Inventory.VillagePanel.sendRemoveRelic) → POST ajaxaction=remove_relic
// The game offers Equip only when the village has no relic and `can_equip` is true.
// Unverified in a live game: calling these from a script, and equipping a relic that is equipped elsewhere (a move).

// A change to make in one village, carried in the URL hash of a relics page link: #tw-relic=equip:12:3456.
const HASH_KEY = 'tw-relic';
const TYPES = new Set(['equip', 'remove']);

export function relicActionHash({ type, relicId, villageId }) {
  return `#${HASH_KEY}=${type}:${relicId}:${villageId}`;
}

export function readRelicActionHash(location) {
  const match = String(location?.hash ?? '').match(new RegExp(`^#${HASH_KEY}=([a-z]+):(\\d+):(\\d+)$`));
  if (!match || !TYPES.has(match[1])) return null;
  return { type: match[1], relicId: match[2], villageId: match[3] };
}

export function clearRelicActionHash(window) {
  const { pathname, search } = window.location;
  window.history?.replaceState?.(window.history.state, '', `${pathname}${search}`);
}

// The live inventory as the game holds it: it stays current after an equip or a removal.
export function readGameRelics(window) {
  const inventory = gameRelicSystem(window)?.Inventory;
  if (!inventory || !Array.isArray(inventory.all_relics)) throw new Error('The game\'s relic inventory was not found. Open the relics page, Inventory tab.');
  const relics = inventory.all_relics.map(normaliseRelic);
  const villageId = inventory.village_id === null || inventory.village_id === undefined ? null : String(inventory.village_id);
  const villageRelicId = inventory.village_relic?.id === undefined ? null : String(inventory.village_relic.id);
  return { relics, villageId, villageRelic: relics.find((relic) => relic.id === villageRelicId) ?? null, canEquip: Boolean(inventory.can_equip) };
}

export function confirmEquipRelic(window, relicId) {
  const panel = gameRelicSystem(window)?.Inventory?.RelicDetailsPanel;
  if (typeof panel?.equipRelicClick !== 'function') throw new Error('The game\'s Equip control was not found.');
  panel.equipRelicClick(Number(relicId));
}

export function confirmRemoveRelic(window) {
  const send = gameRelicSystem(window)?.Inventory?.VillagePanel?.sendRemoveRelic;
  if (typeof window.RelicSelect?.confirmRemoveRelic !== 'function' || typeof send !== 'function') throw new Error('The game\'s Remove relic control was not found.');
  window.RelicSelect.confirmRemoveRelic(send);
}
