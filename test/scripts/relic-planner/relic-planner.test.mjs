import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Window } from 'happy-dom';
import { mountRelicPlanner, runRelicPlanner } from '../../../src/scripts/relic-planner/relic-planner.mjs';
import { targetsFromCoordinates } from '../../../src/scripts/relic-planner/load-data.mjs';
import { parseRelicInventory } from '../../../src/shared/relics.mjs';
import { groupResponse, mockVillages, overviewMarkup } from '../../../test-site/relic-planner-mock.mjs';

const fixture = await readFile(new URL('../../fixtures/relic-planner/relic_inventory.html', import.meta.url), 'utf8');
const overviewFixture = await readFile(new URL('../../fixtures/relic-planner/relic_overview.html', import.meta.url), 'utf8');
const relics = parseRelicInventory(fixture);
const villages = mockVillages(relics);
const URL_RELICS = 'https://en158.example/game.php?village=1234&screen=relic_system&mode=inventory';

// The relics Overview tab's HTML; the saved page has 10 slots.
const overviewResponse = (html = overviewFixture) => ({ ok: true, text: async () => html });

function open({ url = URL_RELICS, storage = null, overview = overviewFixture } = {}) {
  const window = new Window({ url });
  window.document.write(fixture);
  if (storage) for (const [key, value] of Object.entries(storage)) window.localStorage.setItem(key, value);
  window.game_data = { world: 'en158', player: { id: 1000001 }, village: { id: 1234 }, group_id: '0', units: ['spear', 'axe', 'light', 'ram', 'catapult'] };
  const requests = [];
  const send = async (requestUrl, options) => {
    requests.push({ url: requestUrl, method: options.method, body: String(options.body) });
    if (String(requestUrl).includes('mode=overview')) return overview === null ? { ok: false, status: 500 } : overviewResponse(overview);
    return { ok: true, json: async () => groupResponse(villages) };
  };
  return { window, requests, send };
}

const posts = (requests) => requests.filter((request) => request.method === 'POST');

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

test('plans from the relics page and shows the table, with one request for your slots and one for your villages', async () => {
  const { window, requests, send } = open();
  const panel = mountRelicPlanner({ window, send });
  const document = window.document;
  assert.ok(document.getElementById('relic-planner'));
  assert.deepEqual([...document.querySelectorAll('[data-priority] li')].map((li) => li.dataset.item), ['axe', 'light', 'ram', 'catapult']);
  await panel.plan();
  assert.deepEqual(requests.map((request) => [request.method, request.url]), [
    ['GET', 'https://en158.example/game.php?village=1234&mode=overview&screen=relic_system'],
    ['POST', '/game.php?village=1234&screen=groups&ajax=load_villages_from_group'],
  ]);
  assert.equal(requests[1].body, 'group_id=0');
  assert.match(document.querySelector('[data-summary]').textContent, /10 in all\./, 'the saved Overview tab has 10 slots');
  assert.match(document.querySelector('[data-status]').textContent, /Nothing was changed in the game/);
  assert.equal(document.querySelector('[data-keep]').checked, false, 'Keep equipped relics is off by default');
  const rows = document.querySelectorAll('[data-plan-table] tr[data-relic]');
  assert.ok(rows.length > 0 && rows.length <= 10);
  assert.match(document.querySelector('[data-summary]').textContent, /Target villages: \d+/);
  const villageRows = [...document.querySelectorAll('[data-village-table] tr[data-village]')];
  assert.ok(villageRows.length > 0);
  const [coordinates, relicCell, bonuses] = villageRows[0].children;
  assert.match(coordinates.querySelector('a').textContent, /^\d+\|\d+$/);
  assert.match(relicCell.textContent, /keep|move here|equip|stays put|None/);
  assert.doesNotMatch(document.querySelector('[data-village-table]').textContent, /\+x%/, 'values replace the x in each label');
  const unit = document.querySelector('[data-village-table] td:last-child strong');
  assert.doesNotMatch(unit.textContent, /%|:/, 'only the unit is bold, not the buff');
  assert.doesNotMatch(document.querySelector('[data-village-table]').textContent, /inactive/i, 'inactive relics are left out');
  const changed = [...rows].find((row) => row.dataset.action !== 'keep');
  const link = changed.querySelector('a[data-open-relics]');
  assert.equal(link.target, '_blank', 'opens in a new tab');
  assert.equal(link.rel, 'noopener');
  const linkUrl = new URL(link.href);
  assert.equal(linkUrl.searchParams.get('screen'), 'relic_system');
  assert.equal(linkUrl.searchParams.get('mode'), 'inventory');
  assert.notEqual(linkUrl.searchParams.get('village'), '1234', 'the target village is selected, not the current one');
  assert.equal(linkUrl.hash, `#tw-relic=equip:${changed.dataset.relic}:${linkUrl.searchParams.get('village')}`, 'the hash names the change for the second click');
  const opened = [];
  window.open = (...args) => opened.push(args);
  let reachedPage = false;
  document.body.addEventListener('click', () => { reachedPage = true; });
  link.click();
  assert.deepEqual(opened, [[link.href, '_blank']], 'Open ↗ opens the relics page in a new tab');
  assert.equal(reachedPage, false, 'the game page\'s own click handlers never see it');
  for (const row of rows) if (row.dataset.action === 'keep') assert.equal(row.querySelector('a[data-open-relics]'), null, 'nothing to do for Keep');
  const adds = rows[0].lastElementChild;
  assert.doesNotMatch(adds.querySelector('.rp-simple').textContent, /villages?/, 'plainly, only the buffs');
  assert.match(adds.querySelector('.rp-detail').textContent, /\d+ villages?/, 'Debug adds the villages each buff raises');
  assert.ok(adds.querySelector('.rp-detail'), 'debug details are in the page, hidden by CSS until asked for');
  assert.doesNotMatch(adds.textContent, /\+x%/);
  const panelElement = document.getElementById('relic-planner');
  assert.equal(panelElement.classList.contains('rp-debug'), false, 'Debug is off by default');
  const debug = document.querySelector('[data-debug]');
  debug.checked = true;
  debug.dispatchEvent(new window.Event('change'));
  assert.equal(panelElement.classList.contains('rp-debug'), true);
  assert.equal(panel.settings.debug, true, 'saved with the other settings');

  // With Keep equipped relics on, the 10 active relics fill every slot.
  const keep = document.querySelector('[data-keep]');
  keep.checked = true;
  keep.dispatchEvent(new window.Event('change'));
  await panel.plan();
  assert.ok(document.querySelector('[data-empty]'));
  assert.ok(document.querySelector('[data-fixed] summary').textContent.includes('Staying put: 24'), '10 kept and 14 inactive');
  assert.equal(requests.length, 2, 'the slots and the village list are loaded once per run');
});

test('reorders, switches off and weights items, and saves the choices per world', async () => {
  const first = open();
  mountRelicPlanner({ window: first.window, send: first.send });
  const document = first.window.document;
  document.querySelector('[data-item="ram"] [data-up]').click();
  const box = document.querySelector('[data-item="light"] [data-on]');
  box.checked = false;
  box.dispatchEvent(new first.window.Event('change', { bubbles: true }));
  const scoring = document.querySelector('[data-scoring]');
  scoring.value = 'weights';
  scoring.dispatchEvent(new first.window.Event('change'));
  const weight = document.querySelector('[data-item="axe"] [data-weight]');
  weight.value = '7';
  weight.dispatchEvent(new first.window.Event('change', { bubbles: true }));

  const second = open({ storage: { ...first.window.localStorage } });
  const panel = mountRelicPlanner({ window: second.window, send: second.send });
  const again = second.window.document;
  assert.deepEqual([...again.querySelectorAll('[data-priority] li')].map((li) => li.dataset.item), ['axe', 'ram', 'light', 'catapult']);
  assert.equal(again.querySelector('[data-item="light"] [data-on]').checked, false);
  assert.equal(again.querySelector('[data-scoring]').value, 'weights');
  assert.equal(again.querySelector('[data-item="axe"] [data-weight]').value, '7');
  assert.equal(panel.settings.scoring, 'weights');
});

test('Coordinates mode plans only for your villages at those coordinates and warns about the rest', async () => {
  const { window, send } = open();
  const panel = mountRelicPlanner({ window, send });
  const document = window.document;
  const mode = document.querySelector('[data-mode]');
  mode.value = 'coordinates';
  mode.dispatchEvent(new window.Event('change'));
  assert.equal(document.querySelector('[data-coordinates-box]').hidden, false);
  const [a, b] = villages;
  document.querySelector('[data-coordinates]').value = `${a.x}|${a.y} ${b.x}|${b.y} 100|100`;
  await panel.plan();
  assert.match(document.querySelector('[data-summary]').textContent, /Target villages: 2\./);
  assert.match(document.querySelector('[data-warnings]').textContent, /Not your villages, ignored: 100\|100/);
});

test('switching goal shows that goal\'s items', () => {
  const { window, send } = open();
  mountRelicPlanner({ window, send });
  const goal = window.document.querySelector('[data-goal]');
  goal.value = 'noble';
  goal.dispatchEvent(new window.Event('change'));
  assert.deepEqual([...window.document.querySelectorAll('[data-priority] li')].map((li) => li.dataset.item), ['noble']);
});

test('shows a failed village request instead of a plan', async () => {
  const { window } = open();
  const messages = [];
  window.UI = { ErrorMessage: (message) => messages.push(message), SuccessMessage: () => {} };
  const panel = mountRelicPlanner({ window, send: async () => ({ ok: false, status: 503 }) });
  await panel.plan();
  assert.match(window.document.querySelector('[data-status]').textContent, /HTTP 503/);
  assert.match(messages[0], /Relic Planner: .*HTTP 503/);
  assert.equal(window.document.querySelector('[data-plan]').disabled, false);
});

test('from any other page it opens the relics page; on it, it mounts', async () => {
  const elsewhere = new Window({ url: 'https://en158.example/game.php?village=7&screen=overview' });
  const destinations = [];
  elsewhere.location.assign = (url) => destinations.push(url);
  assert.equal(runRelicPlanner(elsewhere), null);
  assert.deepEqual(destinations, ['https://en158.example/game.php?village=7&mode=inventory&screen=relic_system']);
  const { window } = open();
  window.fetch = async () => ({ ok: true, json: async () => groupResponse(villages) });
  assert.ok(runRelicPlanner(window).panel);
  await settle();
});

test('coordinates that are not yours are split off', () => {
  const own = [{ id: '1', x: 500, y: 500 }, { id: '2', x: 501, y: 501 }];
  assert.deepEqual(targetsFromCoordinates('500|500, 600|600 500|500', own), { targets: [own[0]], notYours: ['600|600'] });
});

test('Debug shows how much each village gains when the cap cuts a stat short', async () => {
  const { renderPlan } = await import('../../../src/scripts/relic-planner/table-view.mjs');
  const row = {
    relic: { id: '1', name: 'Relic 1', quality: 'polished' }, buffs: [], hostId: '1', host: { id: '1', name: 'A', x: 500, y: 500 }, action: 'equip', covered: 4, gains: [],
    adds: [
      { id: '3', label: 'Axeman: +x% offense and defense power', value: 10, goal: true, reach: [{ added: 10, villages: 1 }, { added: 5, villages: 2 }], capped: 1 },
      { id: '15', label: '+x% wood production', value: 4, goal: false, reach: [], capped: 4 },
    ],
  };
  const plan = { warnings: [], items: [], rows: [row], removed: [], fixed: [], noGoal: [], trade: [], villages: [], slots: { max: 10, fixed: 0, planned: 1 }, summary: { targets: 4, before: { covered: 0 }, after: { covered: 3 } } };
  const window = new Window();
  window.document.body.innerHTML = renderPlan(plan, { location: new URL('https://en158.example/game.php?village=1&screen=relic_system') });
  const [simple, wood] = [...window.document.querySelectorAll('.rp-simple')].map((element) => element.textContent);
  const [detail, woodDetail] = [...window.document.querySelectorAll('.rp-detail')].map((element) => element.textContent);
  assert.equal(simple, 'Axeman: +10% offense and defense power');
  assert.equal(wood, '+4% wood production');
  assert.equal(detail, 'Axeman: +10% offense and defense power: +10% in 1 village, +5% in 2 villages (capped at 20% per village) (1 village already at 20%: nothing added there)');
  assert.match(woodDetail, /adds nothing: every village in range is already at 20%/);
});

test('buffs show the unit in bold and the buff plain', async () => {
  const { renderPlan } = await import('../../../src/scripts/relic-planner/table-view.mjs');
  const stats = [
    { id: '3', label: 'Axeman: +x% offense and defense power', value: 12, before: 12, goal: true },
    { id: '15', label: '+x% wood production', value: 4, before: 4, goal: false },
  ];
  const plan = { warnings: [], items: [], rows: [], removed: [], fixed: [], noGoal: [], trade: [], villages: [{ village: { id: '1', name: 'A', x: 500, y: 500 }, relic: null, action: null, removed: null, stats }], slots: { max: 10, fixed: 0, planned: 0 }, summary: { targets: 1, before: { covered: 1 }, after: { covered: 1 } } };
  const window = new Window();
  window.document.body.innerHTML = renderPlan(plan, { location: new URL('https://en158.example/game.php?village=1&screen=relic_system') });
  const cell = window.document.querySelector('[data-village] td:last-child');
  assert.equal(cell.innerHTML, '<strong>Axeman</strong>: +12% offense and defense power<br>+4% wood production');
});

test('Active group plans for the group active in the game, with relics placed in any of your villages', async () => {
  const { window, requests } = open();
  window.game_data.group_id = '26642';
  const inGroup = villages.filter((village, index) => index % 4 === 0);
  const send = async (url, options) => {
    const body = String(options.body);
    requests.push({ url, method: options.method, body });
    return { ok: true, json: async () => groupResponse(body === 'group_id=0' ? villages : inGroup, '26642') };
  };
  const panel = mountRelicPlanner({ window, send });
  const document = window.document;
  const mode = document.querySelector('[data-mode]');
  assert.deepEqual([...mode.options].map((option) => option.textContent), ['All villages', 'Active group', 'Coordinates']);
  mode.value = 'group';
  mode.dispatchEvent(new window.Event('change'));
  await panel.plan();
  assert.deepEqual(posts(requests).map((request) => request.body).sort(), ['group_id=0', 'group_id=26642']);
  assert.match(document.querySelector('[data-summary]').textContent, new RegExp(`Target villages: ${inGroup.length}\\.`));
  await panel.plan();
  assert.equal(posts(requests).length, 2, 'each group is loaded once per run');
});

test('Active group with no group active plans for all villages and says so', async () => {
  const { window, send, requests } = open();
  const panel = mountRelicPlanner({ window, send });
  const mode = window.document.querySelector('[data-mode]');
  mode.value = 'group';
  mode.dispatchEvent(new window.Event('change'));
  await panel.plan();
  assert.equal(posts(requests).length, 1);
  assert.match(window.document.querySelector('[data-warnings]').textContent, /No group is active in the game/);
  assert.match(window.document.querySelector('[data-summary]').textContent, new RegExp(`Target villages: ${villages.length}\\.`));
});

test('on the map it fetches the relics page once, draws the plan and centres the map from the legend', async () => {
  const { mockTwMap } = await import('../../../test-site/relic-planner-mock.mjs');
  const { mountRelicPlannerOnMap } = await import('../../../src/scripts/relic-planner/relic-planner.mjs');
  const window = new Window({ url: 'https://en158.example/game.php?village=1234&screen=map' });
  window.document.body.innerHTML = '<div id="map_whole"><div id="map"></div></div>';
  window.game_data = { world: 'en158', player: { id: 1000001 }, village: { id: 1234 }, group_id: '0', units: ['spear', 'axe', 'light', 'ram', 'catapult'] };
  const drawn = [];
  window.HTMLCanvasElement.prototype.getContext = () => new Proxy({}, { get: (target, key) => (key === 'fillText' ? (text) => drawn.push(text) : typeof key === 'string' && /Rect/.test(key) ? () => {} : target[key]), set: (target, key, value) => { target[key] = value; return true; } });
  const map = mockTwMap(window, window.document.getElementById('map'), villages);
  const requests = [];
  const send = async (url, options) => {
    requests.push(`${options.method} ${url}`);
    if (String(url).includes('mode=overview')) return overviewResponse();
    if (String(url).includes('screen=relic_system')) return { ok: true, text: async () => fixture };
    return { ok: true, json: async () => groupResponse(villages) };
  };
  const panel = mountRelicPlannerOnMap({ window, send });
  assert.ok(window.document.getElementById('relic-planner'), 'the panel sits above the map');
  await panel.plan();
  assert.deepEqual(requests, [
    'GET https://en158.example/game.php?village=1234&mode=inventory&screen=relic_system',
    'GET https://en158.example/game.php?village=1234&mode=overview&screen=relic_system',
    'POST /game.php?village=1234&screen=groups&ajax=load_villages_from_group',
  ]);
  assert.match(window.document.querySelector('[data-summary]').textContent, /10 in all\./);
  const items = [...window.document.querySelectorAll('[data-legend] li')];
  assert.ok(items.length > 0 && items.length <= 10);
  assert.ok(window.document.querySelectorAll('#map canvas.tw-overlay-relic-planner').length > 0, 'each sector gets the overlay');
  items[0].querySelector('[data-focus]').click();
  const [x, y] = items[0].querySelector('[data-focus]').dataset.focus.split('|').map(Number);
  assert.deepEqual(map.center(), { x, y });
  assert.ok(drawn.length > 0, 'numbers are drawn on the map');
  await panel.plan();
  assert.equal(requests.length, 3, 'the relics page, the slots and the village list are loaded once per run');
  assert.equal(window.document.querySelectorAll('[data-compare] tr').length, 5, 'Debug compares now and the three strategies');
});

test('the quickbar link on the map shows the map view', () => {
  const window = new Window({ url: 'https://en158.example/game.php?village=1234&screen=map' });
  window.document.body.innerHTML = '<div id="map_whole"><div id="map"></div></div>';
  window.game_data = { world: 'en158', village: { id: 1234 }, units: [] };
  window.TWMap = { mapHandler: { spawnSector() {} }, map: { pixelByCoord: () => [0, 0], sectorSize: 5 } };
  assert.ok(runRelicPlanner(window).panel);
});

test('plans for the slots you have: two more slots, up to two more relics', async () => {
  const { window, send } = open({ overview: overviewMarkup({ unlocked: 12, used: 10, locked: 3 }) });
  const panel = mountRelicPlanner({ window, send });
  await panel.plan();
  const [, fixed, planned, max] = window.document.querySelector('[data-summary]').textContent.match(/Relic slots: (\d+) staying put, (\d+) planned, (\d+) in all\./).map(Number);
  assert.equal(max, 12, 'locked slots are not counted');
  assert.ok(fixed + planned <= 12);
  assert.ok(fixed + planned > 10, 'the two free slots are used');
  assert.equal(window.document.querySelector('[data-warnings]')?.textContent.includes('slots are assumed') ?? false, false);
});

test('if the Overview tab can\'t be loaded it plans for 10 slots and says so', async () => {
  const { window, send } = open({ overview: null });
  const panel = mountRelicPlanner({ window, send });
  await panel.plan();
  assert.match(window.document.querySelector('[data-warnings]').textContent, /could not be loaded \(HTTP 500\), so 10 relic slots are assumed/);
  assert.match(window.document.querySelector('[data-summary]').textContent, /10 in all\./);
});

test('shows its progress while planning', async () => {
  const { window, send } = open();
  const panel = mountRelicPlanner({ window, send });
  const status = window.document.querySelector('[data-status]');
  const seen = new Set();
  new window.MutationObserver(() => seen.add(status.textContent)).observe(status, { childList: true, characterData: true, subtree: true });
  await panel.plan();
  await settle();
  assert.ok([...seen].some((text) => /^Planning… (relic \d+ of \d+|trying swaps, round \d+)$/.test(text)), [...seen].join(' | '));
  assert.ok([...seen].some((text) => text.startsWith('Comparing strategies…')), 'then the other strategies for Debug');
  assert.match(status.textContent, /Nothing was changed in the game/);
});
