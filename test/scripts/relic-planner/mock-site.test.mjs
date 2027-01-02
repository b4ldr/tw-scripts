import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Window } from 'happy-dom';
import { mountRelicPlannerMock } from '../../../test-site/relic-planner-mock.mjs';

const fixture = await readFile(new URL('../../fixtures/relic-planner/relic_inventory.html', import.meta.url), 'utf8');

// Waits until the planner's status line says the plan is done (requests are spaced 300 ms apart).
async function planned(document) {
  for (let waited = 0; waited < 3000; waited += 25) {
    if (/Nothing was changed/.test(document.querySelector('[data-status]')?.textContent ?? '')) return;
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
  assert.fail(`The plan did not finish: ${document.querySelector('[data-status]')?.textContent}`);
}

function open(url = 'http://127.0.0.1:8000/test-site/relic-planner-test.html') {
  const window = new Window({ url });
  window.document.body.innerHTML = '<div id="mock-page"></div>';
  window.fetch = () => assert.fail('Unexpected network request');
  return window;
}

test('runs the planner on the saved inventory without contacting the game', async () => {
  const window = open();
  const mock = mountRelicPlannerMock(window, { fixture });
  assert.equal(mock.relics.length, 99);
  assert.ok(mock.villages.length > 24);
  assert.ok(window.document.getElementById('page_inventory'));
  window.document.getElementById('mock-run').click();
  const panel = window.document.getElementById('relic-planner');
  assert.ok(panel);
  panel.querySelector('[data-plan]').click();
  await planned(window.document);
  assert.ok(panel.querySelectorAll('[data-plan-table] tr[data-relic]').length > 0);
  assert.deepEqual(mock.requests.map((request) => [request.method, request.url.includes('mode=overview') || request.body]), [['GET', true], ['POST', 'group_id=0']]);
  assert.match(panel.querySelector('[data-summary]').textContent, /10 in all\./, 'the 2 locked slots of the fake game are not counted');
});

test('every village holding a relic in the saved page is in the made-up village list', () => {
  const mock = mountRelicPlannerMock(open(), { fixture });
  const ids = new Set(mock.villages.map((village) => village.id));
  for (const relic of mock.relics) if (relic.villageId) assert.ok(ids.has(relic.villageId), relic.villageId);
});

test('refuses to run off test hosts', () => {
  assert.throws(() => mountRelicPlannerMock(open('https://en158.tribalwars.net/test-site/relic-planner-test.html'), { fixture }), /only on localhost/);
});

test('Open ↗ then Run Relic Planner makes the change through confirmation boxes, one per click', async () => {
  const window = open();
  const confirms = [];
  window.confirm = (text) => {
    confirms.push(text);
    return true;
  };
  const mock = mountRelicPlannerMock(window, { fixture });
  const document = window.document;
  document.getElementById('mock-run').click();
  document.querySelector('[data-plan]').click();
  await planned(window.document);
  // All 10 slots are in use: the relics under Remove first come off first, one click and one confirmation each.
  const removals = [...document.querySelectorAll('[data-removed] a[data-open-relics]')];
  assert.ok(removals.length > 0);
  for (const link of removals) {
    link.click();
    document.getElementById('mock-run').click();
  }
  assert.equal(mock.requests.filter((request) => request.url.includes('remove_relic')).length, removals.length);
  assert.equal(confirms.length, removals.length);
  confirms.length = 0;

  const row = [...document.querySelectorAll('[data-plan-table] tr[data-relic]')].find((entry) => entry.dataset.action === 'equip');
  const relicId = row.dataset.relic;
  row.querySelector('a[data-open-relics]').click();
  assert.match(window.location.hash, new RegExp(`^#tw-relic=equip:${relicId}:\\d+$`));
  const villageId = new URL(row.querySelector('a[data-open-relics]').href).searchParams.get('village');
  assert.equal(String(window.game_data.village.id), villageId);

  // Each click opens at most one confirmation; the village may need a Remove before the Equip.
  for (let click = 0; click < 3 && !mock.requests.some((request) => request.body === `relic_id=${relicId}`); click += 1) document.getElementById('mock-run').click();
  assert.ok(confirms.length >= 1 && confirms.length <= 2);
  const equipped = mock.rawRelics.find((relic) => String(relic.id) === relicId);
  assert.equal(String(equipped.village_id), villageId);
  document.getElementById('mock-run').click();
  assert.match(document.getElementById('mock-message').textContent, /is equipped in this village\. Done\./);
  assert.equal(window.location.hash, '', 'the link is cleared once the change is made');
});

test('without confirming, nothing is sent', () => {
  const window = open('http://127.0.0.1:8000/test-site/relic-planner-test.html');
  window.confirm = () => false;
  const mock = mountRelicPlannerMock(window, { fixture });
  const free = mock.rawRelics.find((relic) => relic.village_id === null && !relic.trade_offer_id);
  const host = mock.villages.find((village) => !mock.rawRelics.some((relic) => String(relic.village_id) === village.id));
  window.history.replaceState(null, '', `?village=${host.id}#tw-relic=equip:${free.id}:${host.id}`);
  window.game_data.village.id = Number(host.id);
  window.RelicSystem.Inventory.village_id = host.id;
  window.RelicSystem.Inventory.can_equip = true;
  window.document.getElementById('mock-run').click();
  assert.deepEqual(mock.requests, []);
});

test('the mock map fetches the saved relics page from the fake game and draws the plan', async () => {
  const { mountRelicPlannerMapMock } = await import('../../../test-site/relic-planner-mock.mjs');
  const window = open('http://127.0.0.1:8000/test-site/relic-planner-test.html?view=map');
  window.HTMLCanvasElement.prototype.getContext = () => new Proxy({}, { get: (target, key) => (typeof key === 'string' && /Rect|Text/.test(key) ? () => {} : target[key]), set: (target, key, value) => { target[key] = value; return true; } });
  const mock = mountRelicPlannerMapMock(window, { fixture });
  const document = window.document;
  assert.ok(document.querySelectorAll('#map .mock-map-village').length > 0, 'villages are on the mock map');
  document.getElementById('mock-run').click();
  document.querySelector('[data-plan]').click();
  await planned(document);
  assert.deepEqual(mock.requests.map((request) => request.method), ['GET', 'GET', 'POST']);
  assert.ok(document.querySelectorAll('[data-legend] li').length > 0);
  assert.ok(document.querySelectorAll('#map canvas.tw-overlay-relic-planner').length > 0);
  document.querySelector('[data-move="5,0"]').click();
  assert.equal(document.getElementById('mock-center').textContent, '505|500');
  assert.ok(document.querySelectorAll('#map canvas.tw-overlay-relic-planner').length > 0, 'the overlay is redrawn as the map moves');
});

test('Open ↗ on the mock map goes to the mock relics page of that village, with the change', async () => {
  const { mountRelicPlannerMapMock } = await import('../../../test-site/relic-planner-mock.mjs');
  const window = open('http://127.0.0.1:8000/test-site/relic-planner-test.html?view=map');
  window.HTMLCanvasElement.prototype.getContext = () => null;
  const destinations = [];
  window.location.assign = (url) => destinations.push(url);
  mountRelicPlannerMapMock(window, { fixture });
  const document = window.document;
  document.getElementById('mock-run').click();
  document.querySelector('[data-plan]').click();
  await planned(document);
  const link = document.querySelector('a[data-open-relics]');
  link.click();
  const url = new URL(link.href);
  assert.deepEqual(destinations, [`/test-site/relic-planner-test.html?village=${url.searchParams.get('village')}${url.hash}`]);
});

test('the mock relics page opened that way starts in that village', () => {
  const window = open('http://127.0.0.1:8000/test-site/relic-planner-test.html?village=3001#tw-relic=equip:2:3001');
  mountRelicPlannerMock(window, { fixture });
  assert.equal(String(window.game_data.village.id), '3001');
});
