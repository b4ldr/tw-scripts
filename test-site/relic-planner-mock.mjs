// Mock of the relics page (Inventory tab) Relic Planner runs on. Nothing here talks to Tribal Wars: the
// relics come from a saved page (test/fixtures/relic-planner/relic_inventory.html), and the village list
// the script asks for is made up here, with every village that holds a relic in the saved page.
import { parseRelicInventory } from '../src/shared/relics.mjs';
import { mountRelicPlanner } from '../src/scripts/relic-planner/relic-planner.mjs';
import { isTestHost } from './test-host.mjs';

export const MOCK_WORLD = 'mock-world';
const INIT_MARKER = 'RelicSystem.Inventory.init(';

// Deterministic villages around 500|500: the relic hosts first, then `extra` more.
export function mockVillages(relics, { extra = 80, seed = 7 } = {}) {
  let state = seed;
  const random = () => (state = (state * 16807) % 2147483647) / 2147483647;
  const used = new Set();
  const villages = [];
  const add = (id) => {
    let x;
    let y;
    do {
      x = 490 + Math.floor(random() * 24);
      y = 490 + Math.floor(random() * 24);
    } while (used.has(`${x}|${y}`));
    used.add(`${x}|${y}`);
    villages.push({ id: String(id), name: `${String(villages.length + 1).padStart(4, '0')} Mock village`, x, y });
  };
  for (const id of new Set(relics.map((relic) => relic.villageId).filter(Boolean))) add(id);
  for (let index = 0; index < extra; index += 1) add(3000 + index);
  return villages;
}

// The same layout as the game's load_villages_from_group response.
export function groupResponse(villages, groupId = '0') {
  const rows = villages.map((village) => `<tr><td><a href="#" data-village-id="${village.id}" data-group-id="${groupId}" class="select-village">${village.name}</a></td><td style="font-weight:bold; width:100px; text-align:right">${village.x}|${village.y}</td></tr>`).join('');
  return { response: { html: `<div id="group_popup_content_container"><table id="group_table" class="vis"><tbody>${rows}</tbody></table></div>` }, game_data: { group_id: groupId } };
}

// The parts of the saved page the script reads: the inventory area and the inventory data, kept inert.
export function inventoryMarkup(fixture, DOMParser) {
  const saved = new DOMParser().parseFromString(fixture, 'text/html');
  const inventory = saved.getElementById('page_inventory');
  const script = [...saved.querySelectorAll('script')].find((element) => element.textContent.includes(INIT_MARKER));
  if (!inventory || !script) throw new Error('The saved relics page is incomplete.');
  const data = script.textContent.replace(/<\/script/gi, '<\\/script');
  return `${inventory.outerHTML}<script type="text/plain" data-relic-inventory>${data}</script>`;
}

export function mountRelicPlannerMock(window, { fixture }) {
  if (!isTestHost(window.location)) throw new Error('The relic planner mock runs only on localhost or the published test site.');
  const document = window.document;
  const relics = parseRelicInventory(fixture);
  const villages = mockVillages(relics);
  const requests = [];
  window.game_data = { world: MOCK_WORLD, screen: 'relic_system', mode: 'inventory', player: { id: 1000001 }, village: { id: 1234 }, group_id: '0', units: ['spear', 'sword', 'axe', 'spy', 'light', 'heavy', 'ram', 'catapult', 'knight', 'snob', 'militia'] };
  const send = async (url, options = {}) => {
    requests.push({ url: String(url), method: options.method ?? 'GET', body: String(options.body ?? '') });
    if (String(url).includes('ajax=load_villages_from_group')) return { ok: true, status: 200, json: async () => groupResponse(villages, new URLSearchParams(String(options.body ?? '')).get('group_id') ?? '0') };
    return { ok: false, status: 404, json: async () => ({}) };
  };
  const root = document.getElementById('mock-page');
  root.innerHTML = `
    <section class="mock-tools">
      <h2>Relics: Inventory</h2>
      <p>A saved inventory of ${relics.length} relics, and ${villages.length} made-up villages (every village holding a relic, plus more around them). <strong>Run Relic Planner</strong> stands in for your quickbar link.</p>
      <p><button type="button" class="mock-run" id="mock-run">Run Relic Planner</button></p>
    </section>
    <section class="mock-game" id="mock-content">${inventoryMarkup(fixture, window.DOMParser)}</section>`;
  const run = () => mountRelicPlanner({ window, send, gameData: window.game_data });
  document.getElementById('mock-run').addEventListener('click', run);
  return { run, requests, villages, relics };
}
