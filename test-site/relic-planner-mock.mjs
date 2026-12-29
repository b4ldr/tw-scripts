// Mock of the relics page (Inventory tab) Relic Planner runs on. Nothing here talks to Tribal Wars: the
// relics come from a saved page (test/fixtures/relic-planner/relic_inventory.html), and the village list
// the script asks for is made up here, with every village that holds a relic in the saved page.
import { extractJsonArrayAfter, parseRelicInventory } from '../src/shared/relics.mjs';
import { startRelicPlanner } from '../src/scripts/relic-planner/relic-planner.mjs';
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

// A stand-in for the game's relic controls (RelicSystem.Inventory, RelicSelect) that the second click
// uses. Its confirmation boxes are the browser's confirm(); a confirmed change is recorded as a request
// and applied to the mock inventory, and the page's inventory data is rewritten to match.
function mockGameRelics(window, rawRelics, { requests, onChange }) {
  const inventory = {
    village_id: null,
    all_relics: rawRelics,
    village_relic: null,
    can_equip: false,
    RelicDetailsPanel: {
      equipRelicClick(id) {
        const relic = rawRelics.find((entry) => String(entry.id) === String(id));
        if (!relic || !window.confirm(`Equip ${relic.name} in this village?\n\nIt can't be removed for 24 hours.`)) return;
        requests.push({ method: 'POST', url: 'game.php?screen=relic_system&ajaxaction=equip_relic', body: `relic_id=${id}` });
        Object.assign(relic, { village_id: Number(inventory.village_id), equipped_at: '2026-12-29 12:00:00', remaining_removal_cooldown: 86400000 });
        refresh(`Equipped ${relic.name}.`);
      },
    },
    VillagePanel: {
      sendRemoveRelic() {
        const relic = inventory.village_relic;
        if (!relic) return;
        requests.push({ method: 'POST', url: 'game.php?screen=relic_system&ajaxaction=remove_relic', body: '' });
        Object.assign(relic, { village_id: null, equipped_at: null, remaining_removal_cooldown: null });
        refresh(`Removed ${relic.name}.`);
      },
    },
  };
  function refresh(message) {
    inventory.village_relic = rawRelics.find((relic) => relic.village_id !== null && String(relic.village_id) === String(inventory.village_id)) ?? null;
    const active = rawRelics.filter((relic) => relic.village_id !== null && !relic.inactive_until).length;
    inventory.can_equip = !inventory.village_relic && active < 10;
    if (message) onChange(message);
  }
  window.RelicSystem = { Inventory: inventory };
  window.RelicSelect = { confirmRemoveRelic: (send) => { if (window.confirm('Remove the relic from this village?')) send(); } };
  return {
    setVillage(id) {
      inventory.village_id = String(id);
      refresh();
    },
  };
}

export function mountRelicPlannerMock(window, { fixture }) {
  if (!isTestHost(window.location)) throw new Error('The relic planner mock runs only on localhost or the published test site.');
  const document = window.document;
  const relics = parseRelicInventory(fixture);
  const villages = mockVillages(relics);
  const requests = [];
  const rawRelics = JSON.parse(extractJsonArrayAfter(fixture, INIT_MARKER));
  window.game_data = { world: MOCK_WORLD, screen: 'relic_system', mode: 'inventory', player: { id: 1000001 }, village: { id: 1234 }, group_id: '26642', units: ['spear', 'sword', 'axe', 'spy', 'light', 'heavy', 'ram', 'catapult', 'knight', 'snob', 'militia'] };
  const send = async (url, options = {}) => {
    requests.push({ url: String(url), method: options.method ?? 'GET', body: String(options.body ?? '') });
    if (String(url).includes('ajax=load_villages_from_group')) {
      // Group 0 is every village; the mock's active group (26642) holds every third one.
      const groupId = new URLSearchParams(String(options.body ?? '')).get('group_id') ?? '0';
      return { ok: true, status: 200, json: async () => groupResponse(groupId === '0' ? villages : villages.filter((village, index) => index % 3 === 0), groupId) };
    }
    return { ok: false, status: 404, json: async () => ({}) };
  };
  const root = document.getElementById('mock-page');
  root.innerHTML = `
    <section class="mock-tools">
      <h2>Relics: Inventory</h2>
      <p>A saved inventory of ${relics.length} relics, and ${villages.length} made-up villages (every village holding a relic, plus more around them). The active group holds every third village, for <strong>Active group</strong>. <strong>Run Relic Planner</strong> stands in for your quickbar link.</p>
      <p>An <strong>Open ↗</strong> link switches this page to that village (in the game it opens a new tab). Then <strong>Run Relic Planner</strong> again opens the confirmation for the change.</p>
      <p><button type="button" class="mock-run" id="mock-run">Run Relic Planner</button> Current village: <strong id="mock-village"></strong></p>
      <p id="mock-message" role="status"></p>
    </section>
    <section class="mock-game" id="mock-content">${inventoryMarkup(fixture, window.DOMParser)}</section>`;
  const message = (text) => { document.getElementById('mock-message').textContent = text; };
  const villageName = (id) => villages.find((village) => village.id === String(id))?.name ?? `village ${id}`;
  const game = mockGameRelics(window, rawRelics, {
    requests,
    onChange(text) {
      // The game reloads the page after a change; here the saved inventory data is rewritten instead.
      document.querySelector('[data-relic-inventory]').textContent = `${INIT_MARKER}${JSON.stringify(rawRelics)});`;
      message(`${text} (sent to the fake game)`);
    },
  });
  window.UI = { SuccessMessage: message, ErrorMessage: message };
  const setVillage = (id) => {
    window.game_data.village.id = Number(id);
    game.setVillage(id);
    document.getElementById('mock-village').textContent = villageName(id);
  };
  setVillage(window.game_data.village.id);
  document.addEventListener('click', (event) => {
    const link = event.target.closest?.('a[data-open-relics]');
    if (!link) return;
    event.preventDefault();
    const url = new URL(link.href);
    setVillage(url.searchParams.get('village'));
    window.history.replaceState(null, '', `${window.location.pathname}?village=${url.searchParams.get('village')}${url.hash}`);
    message(`Now in ${villageName(url.searchParams.get('village'))}. Choose Run Relic Planner to make the change.`);
  });
  const run = () => startRelicPlanner({ window, send, gameData: window.game_data });
  document.getElementById('mock-run').addEventListener('click', run);
  return { run, requests, villages, relics, rawRelics };
}
