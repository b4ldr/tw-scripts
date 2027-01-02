// Mock of the relics page (Inventory tab) Relic Planner runs on. Nothing here talks to Tribal Wars: the
// relics come from a saved page (test/fixtures/relic-planner/relic_inventory.html), and the village list
// the script asks for is made up here, with every village that holds a relic in the saved page.
import { extractJsonArrayAfter, parseRelicInventory } from '../src/shared/relics.mjs';
import { mountRelicPlannerOnMap, startRelicPlanner } from '../src/scripts/relic-planner/relic-planner.mjs';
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

const MOCK_UNITS = ['spear', 'sword', 'axe', 'spy', 'light', 'heavy', 'ram', 'catapult', 'knight', 'snob', 'militia'];

// The relics Overview tab's slots, as the game lays them out: `unlocked` slots (the first `used` of them
// hold a relic) and `locked` ones not yet unlocked. The `locked` class is unverified in a live game.
export function overviewMarkup({ unlocked = 10, used = unlocked, locked = 0 } = {}) {
  const slot = (kind) => `<div class="relic-slot${kind ? ` ${kind}` : ''}"><div class="description-container"></div></div>`;
  const slots = [
    ...Array.from({ length: unlocked }, (_, index) => slot(index < used ? 'used' : '')),
    ...Array.from({ length: locked }, () => slot('locked')),
  ];
  return `<div id="page_relic_overview"><h2>Relics</h2><div id="relic_slots">${slots.join('')}</div></div>`;
}

// The fake game server: your villages by group (group 0 is every village; the mock's active group,
// 26642, holds every third one), the relics Overview tab (10 slots and 2 locked) and, for the map, the
// saved relics page.
function mockSend({ villages, requests, fixture = null }) {
  return async (url, options = {}) => {
    requests.push({ url: String(url), method: options.method ?? 'GET', body: String(options.body ?? '') });
    if (String(url).includes('ajax=load_villages_from_group')) {
      const groupId = new URLSearchParams(String(options.body ?? '')).get('group_id') ?? '0';
      return { ok: true, status: 200, json: async () => groupResponse(groupId === '0' ? villages : villages.filter((village, index) => index % 3 === 0), groupId) };
    }
    if (String(url).includes('mode=overview')) return { ok: true, status: 200, text: async () => overviewMarkup({ unlocked: 10, locked: 2 }) };
    if (fixture && String(url).includes('screen=relic_system')) return { ok: true, status: 200, text: async () => fixture };
    return { ok: false, status: 404, json: async () => ({}), text: async () => '' };
  };
}

// The game's relic qualities as the live map page gives them (TWMap.relics.quality_info, map_config.html).
export const QUALITY_INFO = { shoddy: { range: 2, color: [65, 65, 65] }, polished: { range: 2, color: [51, 154, 63] }, refined: { range: 3, color: [22, 116, 204] }, superior: { range: 3, color: [106, 59, 180] }, renowned: { range: 4, color: [180, 87, 59] } };

// A small stand-in for the game map (TWMap): a 15 × 11 field view built from 5 × 5 field sectors. It draws
// each sector through TWMap.mapHandler.spawnSector, as the script expects the game to, so the script's
// overlay is drawn the same way. Fields are 53 × 38 pixels, as on the live map.
export function mockTwMap(window, container, villages) {
  const document = window.document;
  const tile = [53, 38];
  const size = 5;
  const view = [15, 11];
  const byField = new Map(villages.map((village) => [`${village.x}|${village.y}`, village]));
  let center = { x: 500, y: 500 };
  const map = {
    tileSize: tile,
    relics: { quality_info: QUALITY_INFO },
    map: { sectorSize: size, scale: tile, pixelByCoord: (x, y) => [x * tile[0], y * tile[1]] },
    mapHandler: {
      spawnSector(data, sector) {
        for (let dx = 0; dx < size; dx += 1) {
          for (let dy = 0; dy < size; dy += 1) {
            const village = byField.get(`${sector.x + dx}|${sector.y + dy}`);
            if (!village) continue;
            const marker = document.createElement('div');
            marker.className = 'mock-map-village';
            marker.title = `${village.name} (${village.x}|${village.y})`;
            marker.textContent = `${village.x}|${village.y}`;
            sector.appendElement(marker, dx, dy);
          }
        }
      },
    },
    focus(x, y) {
      center = { x, y };
      render();
    },
    reload: () => render(),
    center: () => ({ ...center }),
  };
  function render() {
    container.textContent = '';
    const left = center.x - Math.floor(view[0] / 2);
    const top = center.y - Math.floor(view[1] / 2);
    for (let sx = Math.floor(left / size) * size; sx < left + view[0]; sx += size) {
      for (let sy = Math.floor(top / size) * size; sy < top + view[1]; sy += size) {
        const element = document.createElement('div');
        element.className = 'mock-map-sector';
        element.style.left = `${(sx - left) * tile[0]}px`;
        element.style.top = `${(sy - top) * tile[1]}px`;
        element.style.width = `${size * tile[0]}px`;
        element.style.height = `${size * tile[1]}px`;
        container.append(element);
        const sector = {
          x: sx,
          y: sy,
          appendElement(node, dx, dy) {
            node.style.position = 'absolute';
            node.style.left = `${dx * tile[0]}px`;
            node.style.top = `${dy * tile[1]}px`;
            element.append(node);
          },
        };
        map.mapHandler.spawnSector({ x: sx, y: sy }, sector);
      }
    }
  }
  window.TWMap = map;
  render();
  return map;
}

// The map view of the mock: the script fetches the saved relics page and your villages from the fake game,
// and draws its plan on the mock map.
export function mountRelicPlannerMapMock(window, { fixture }) {
  if (!isTestHost(window.location)) throw new Error('The relic planner mock runs only on localhost or the published test site.');
  const document = window.document;
  const relics = parseRelicInventory(fixture);
  const villages = mockVillages(relics);
  const requests = [];
  window.game_data = { world: MOCK_WORLD, screen: 'map', player: { id: 1000001 }, village: { id: 1234 }, group_id: '26642', units: MOCK_UNITS };
  const send = mockSend({ villages, requests, fixture });
  document.getElementById('mock-page').innerHTML = `
    <section class="mock-tools">
      <h2>Map</h2>
      <p>${villages.length} made-up villages around 500|500; the relics come from the saved inventory, fetched from the fake game when you plan. <strong>Run Relic Planner</strong> stands in for your quickbar link. Use the arrows to move the map.</p>
      <p><button type="button" class="mock-run" id="mock-run">Run Relic Planner</button>
        <span class="mock-arrows"><button type="button" data-move="-5,0">◀</button><button type="button" data-move="0,-5">▲</button><button type="button" data-move="0,5">▼</button><button type="button" data-move="5,0">▶</button></span>
        Centre: <strong id="mock-center"></strong></p>
    </section>
    <section class="mock-game" id="mock-content"><div id="map_whole"><div id="map" class="mock-map"></div></div></section>`;
  const map = mockTwMap(window, document.getElementById('map'), villages);
  const showCenter = () => { const { x, y } = map.center(); document.getElementById('mock-center').textContent = `${x}|${y}`; };
  const focus = map.focus;
  map.focus = (x, y) => { focus(x, y); showCenter(); };
  showCenter();
  for (const button of document.querySelectorAll('[data-move]')) {
    button.addEventListener('click', () => {
      const [dx, dy] = button.dataset.move.split(',').map(Number);
      const { x, y } = map.center();
      map.focus(x + dx, y + dy);
    });
  }
  // Open ↗ (a new tab in the game): here it goes to the mock relics page of that village, change included.
  const openRelicsPage = (href) => {
    const url = new URL(href);
    window.location.assign(`${window.location.pathname}?village=${url.searchParams.get('village')}${url.hash}`);
  };
  const run = () => mountRelicPlannerOnMap({ window, send, gameData: window.game_data, open: openRelicsPage });
  document.getElementById('mock-run').addEventListener('click', run);
  return { run, requests, villages, relics, map };
}

export function mountRelicPlannerMock(window, { fixture }) {
  if (!isTestHost(window.location)) throw new Error('The relic planner mock runs only on localhost or the published test site.');
  const document = window.document;
  const relics = parseRelicInventory(fixture);
  const villages = mockVillages(relics);
  const requests = [];
  const rawRelics = JSON.parse(extractJsonArrayAfter(fixture, INIT_MARKER));
  window.game_data = { world: MOCK_WORLD, screen: 'relic_system', mode: 'inventory', player: { id: 1000001 }, village: { id: 1234 }, group_id: '26642', units: MOCK_UNITS };
  const send = mockSend({ villages, requests });
  const root = document.getElementById('mock-page');
  root.innerHTML = `
    <section class="mock-tools">
      <h2>Relics: Inventory</h2>
      <p>A saved inventory of ${relics.length} relics, and ${villages.length} made-up villages (every village holding a relic, plus more around them). The active group holds every third village, for <strong>Active group</strong>. The fake game has 10 relic slots and 2 locked ones. <strong>Run Relic Planner</strong> stands in for your quickbar link.</p>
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
  // Opened from the mock map's Open ↗: start in that village, with the change in the link.
  setVillage(new URLSearchParams(window.location.search).get('village') ?? window.game_data.village.id);
  // Open ↗ (window.open in the game, a new tab): here the page switches to that village instead.
  const openRelicsPage = (href) => {
    const url = new URL(href);
    setVillage(url.searchParams.get('village'));
    window.history.replaceState(null, '', `${window.location.pathname}?village=${url.searchParams.get('village')}${url.hash}`);
    message(`Now in ${villageName(url.searchParams.get('village'))}. Choose Run Relic Planner to make the change.`);
  };
  const run = () => startRelicPlanner({ window, send, gameData: window.game_data, open: openRelicsPage });
  document.getElementById('mock-run').addEventListener('click', run);
  return { run, requests, villages, relics, rawRelics };
}
