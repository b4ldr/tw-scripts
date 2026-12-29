import { parseCoordinateList } from '../../shared/coordinates.mjs';
import { parseRelicInventory, readRelicStatCatalogue } from '../../shared/relics.mjs';
import { ALL_GROUP_ID, fetchGroupVillages } from '../../shared/village-groups.mjs';

// The relics and stat list come from the relics page itself (no request). Your villages come from one
// POST for group 0 (all villages), loaded once per run.
export function readRelicsPage(document) {
  return { relics: parseRelicInventory(document), catalogue: readRelicStatCatalogue(document) };
}

export function createVillageLoader({ send, document, villageId, waitForSlot = async () => {} }) {
  let pending = null;
  return {
    allVillages() {
      pending ??= (async () => {
        await waitForSlot();
        const villages = await fetchGroupVillages({ send, document, villageId, groupId: ALL_GROUP_ID });
        if (villages.length === 0) throw new Error('No villages were found in your village list.');
        return villages;
      })().catch((error) => {
        pending = null;
        throw error;
      });
      return pending;
    },
  };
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
