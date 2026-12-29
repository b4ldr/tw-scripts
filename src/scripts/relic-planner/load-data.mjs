import { parseCoordinateList } from '../../shared/coordinates.mjs';
import { getGameScreenUrl } from '../../shared/game-page.mjs';
import { RELICS_MODE, RELICS_SCREEN, parseRelicInventory, readRelicStatCatalogue } from '../../shared/relics.mjs';
import { ALL_GROUP_ID, fetchGroupVillages } from '../../shared/village-groups.mjs';

// The relics and stat list come from the relics page itself (no request). Your villages come from one
// POST for group 0 (all villages), plus one for the active group in Active group mode, each loaded once per run.
export function readRelicsPage(document) {
  return { relics: parseRelicInventory(document), catalogue: readRelicStatCatalogue(document) };
}

// On the map: GET the relics page (Inventory tab) and read it the same way. The HTML is parsed in an
// inert template, so none of its scripts run.
export async function fetchRelicsPage({ send, document, location, waitForSlot = async () => {} }) {
  await waitForSlot();
  const response = await send(getGameScreenUrl(location, RELICS_SCREEN, { mode: RELICS_MODE }), { method: 'GET' });
  if (!response.ok) throw new Error(`The relics page could not be loaded (HTTP ${response.status}).`);
  const html = await response.text();
  const template = document.createElement('template');
  template.innerHTML = html;
  return { relics: parseRelicInventory(html), catalogue: readRelicStatCatalogue(template.content) };
}

export function createVillageLoader({ send, document, villageId, waitForSlot = async () => {} }) {
  const pending = new Map();
  const groupVillages = (groupId) => {
    const id = String(groupId);
    if (!pending.has(id)) {
      pending.set(id, (async () => {
        await waitForSlot();
        return fetchGroupVillages({ send, document, villageId, groupId: id });
      })().catch((error) => {
        pending.delete(id);
        throw error;
      }));
    }
    return pending.get(id);
  };
  return {
    groupVillages,
    async allVillages() {
      const villages = await groupVillages(ALL_GROUP_ID);
      if (villages.length === 0) throw new Error('No villages were found in your village list.');
      return villages;
    },
  };
}

// Active group mode: your villages in the group, as the same objects as in the full list.
export function targetsFromGroup(groupVillages, villages) {
  const byId = new Map(villages.map((village) => [village.id, village]));
  return groupVillages.map((village) => byId.get(village.id)).filter(Boolean);
}

// Coordinates mode: your villages at the pasted coordinates. Relics buff only your own villages, so the
// other coordinates are returned separately for a warning.
export function targetsFromCoordinates(text, villages) {
  const byCoord = new Map(villages.map((village) => [`${village.x}|${village.y}`, village]));
  const targets = [];
  const notYours = [];
  for (const { x, y, coord } of parseCoordinateList(text)) {
    const village = byCoord.get(`${x}|${y}`);
    if (village) targets.push(village);
    else notYours.push(coord);
  }
  return { targets, notYours };
}
