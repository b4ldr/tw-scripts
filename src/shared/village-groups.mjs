import { parseCoordinates } from './coordinates.mjs';
import { postGameAction } from './game-request.mjs';

// Your villages by group, from the endpoint behind the game's village list (the group popup).
// Group 0 is "all": every one of your villages. `game_data.group_id` is the group active in the game.
// Confirmed: a POST to game.php?village=…&screen=groups&ajax=load_villages_from_group returning
// { response: { html }, game_data } (test/fixtures/relic-planner/load_villages_from_group.json).
// Unverified: the request body (`group_id`). See docs/tw-api.md.
export const ALL_GROUP_ID = '0';

export function activeGroupId(gameData) {
  const id = String(gameData?.group_id ?? ALL_GROUP_ID);
  return /^\d+$/.test(id) ? id : ALL_GROUP_ID;
}

// Each row: a.select-village (data-village-id, name) and a cell with "x|y". Some of your villages keep a
// default name such as "Barbarian village", so nothing is filtered by name. `document` parses the HTML
// in an inert <template>, so its script does not run.
export function parseGroupVillages(json, document) {
  const html = json?.response?.html;
  if (typeof html !== 'string') throw new Error('The village list could not be read.');
  const template = document.createElement('template');
  template.innerHTML = html;
  const villages = [];
  for (const link of template.content.querySelectorAll('a.select-village[data-village-id]')) {
    const cells = link.closest('tr')?.querySelectorAll('td') ?? [];
    const coordinates = parseCoordinates(cells[cells.length - 1]?.textContent);
    if (!coordinates) continue;
    villages.push({ id: String(link.dataset.villageId), name: link.textContent.trim(), x: coordinates.x, y: coordinates.y, coord: coordinates.coord });
  }
  return villages;
}

export async function fetchGroupVillages({ send, document, villageId, groupId = ALL_GROUP_ID }) {
  const query = villageId ? { village: String(villageId) } : {};
  Object.assign(query, { screen: 'groups', ajax: 'load_villages_from_group' });
  const response = await postGameAction({ send, query, form: { group_id: String(groupId) } });
  if (!response?.ok) throw new Error(`The village list could not be loaded (HTTP ${response?.status ?? 'error'}).`);
  return parseGroupVillages(await response.json(), document);
}
