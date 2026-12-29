import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Window } from 'happy-dom';
import { mountRelicPlannerMock } from '../../../test-site/relic-planner-mock.mjs';

const fixture = await readFile(new URL('../../fixtures/relic-planner/relic_inventory.html', import.meta.url), 'utf8');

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
  await new Promise((resolve) => setTimeout(resolve, 50));
  assert.ok(panel.querySelectorAll('[data-plan-table] tr[data-relic]').length > 0);
  assert.deepEqual(mock.requests.map((request) => [request.method, request.body]), [['POST', 'group_id=0']]);
});

test('every village holding a relic in the saved page is in the made-up village list', () => {
  const mock = mountRelicPlannerMock(open(), { fixture });
  const ids = new Set(mock.villages.map((village) => village.id));
  for (const relic of mock.relics) if (relic.villageId) assert.ok(ids.has(relic.villageId), relic.villageId);
});

test('refuses to run off test hosts', () => {
  assert.throws(() => mountRelicPlannerMock(open('https://en158.tribalwars.net/test-site/relic-planner-test.html'), { fixture }), /only on localhost/);
});
