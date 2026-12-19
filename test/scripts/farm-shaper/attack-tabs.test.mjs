import test from 'node:test';
import assert from 'node:assert/strict';
import { Window } from 'happy-dom';
import { attackTabName, batchRanges, createAttackTabs, labelAttackTab, parseAttackTabName } from '../../../src/scripts/farm-shaper/attack-tabs.mjs';

test('splits attacks into batches of 20 by default', () => {
  assert.deepEqual(batchRanges(45), [{ start: 0, end: 20 }, { start: 20, end: 40 }, { start: 40, end: 45 }]);
  assert.deepEqual(batchRanges(20), [{ start: 0, end: 20 }]);
  assert.deepEqual(batchRanges(5, 2), [{ start: 0, end: 2 }, { start: 2, end: 4 }, { start: 4, end: 5 }]);
  assert.deepEqual(batchRanges(0), []);
});

test('names tabs after their attack and reads the name back', () => {
  assert.equal(attackTabName('2002', 7), 'farmshaper_2002_7');
  assert.deepEqual(parseAttackTabName('farmshaper_2002_7'), { targetId: '2002', index: 7 });
  assert.equal(parseAttackTabName(''), null);
  assert.equal(parseAttackTabName('other_2002_7'), null);
});

test('polls only while tabs need watching and ignores pages that are still loading', () => {
  const timers = [];
  const cleared = [];
  const plan = { target: { id: '1', name: 'Barb', coord: '1|1' }, waves: [{ target: null, units: { ram: 5 } }] };
  const prepared = [];
  const loading = { readyState: 'loading' };
  const tab = { closed: false, document: loading };
  const tabs = createAttackTabs({
    plan,
    store: { markPrepared: (...args) => prepared.push(args) },
    getRallyPointUrl: () => 'https://en1.example/game.php?screen=place&target=1',
    open: () => tab,
    setInterval: (fn) => { timers.push(fn); return timers.length; },
    clearInterval: (id) => cleared.push(id),
  });
  assert.equal(tabs.openBatch(0, 1), 1);
  assert.equal(timers.length, 1);
  tabs.tick();
  assert.equal(tabs.state(0), 'opened');

  const page = new Window();
  page.document.body.innerHTML = '<input id="unit_input_ram"><select name="building"></select>';
  tab.document = page.document;
  tabs.tick();
  assert.equal(tabs.state(0), 'confirm');
  assert.deepEqual(prepared, [['1', 0]]);
  tab.closed = true;
  tabs.tick();
  assert.equal(tabs.state(0), 'closed');
  assert.deepEqual(cleared, [1]);
});

test('labels a tab with its attack and keeps the page title without stacking labels', () => {
  const page = new Window();
  page.document.title = 'Rally point - Tribal Wars';
  const plan = { waves: [{ target: null, units: {} }, { target: 'barracks', units: {} }] };
  labelAttackTab(page.document, plan, 1);
  assert.equal(page.document.title, '2/2 Barracks · Rally point - Tribal Wars');
  labelAttackTab(page.document, plan, 0);
  assert.equal(page.document.title, '1/2 Rams · Rally point - Tribal Wars');
});
