import test from 'node:test';
import assert from 'node:assert/strict';
import { Window } from 'happy-dom';
import { drawMarks, mapMarks, renderMapLegend } from '../../../src/scripts/relic-planner/map-view.mjs';

const QUALITY = { polished: { range: 2, color: [51, 154, 63] }, superior: { range: 3, color: [106, 59, 180] } };
const host = (id, x, y) => ({ id: String(id), name: `Village ${id}`, x, y });
const relic = (id, quality, range) => ({ id: String(id), name: `Relic ${id}`, quality, range });

const plan = {
  warnings: [],
  rows: [
    { relic: relic(1, 'superior', 3), host: host(10, 500, 500), hostId: '10', action: 'equip' },
    { relic: relic(2, 'polished', 2), host: host(11, 520, 500), hostId: '11', action: 'keep' },
  ],
  fixed: [
    { relic: relic(3, 'polished', 2), state: 'cooldown', host: host(12, 510, 510) },
    { relic: relic(4, 'polished', 2), state: 'inactive', host: host(13, 530, 530) },
  ],
  removed: [{ relic: relic(5, 'polished', 2), host: host(14, 490, 490) }],
  summary: { targets: 20, before: { covered: 3 }, after: { covered: 9 } },
  slots: { max: 8, fixed: 1, planned: 2 },
};

test('numbers the planned relics in their quality colour and greys the relics staying put; inactive ones are left out', () => {
  const marks = mapMarks(plan, QUALITY);
  assert.deepEqual(marks.map(({ number, x, y, range, colour, planned }) => [number, x, y, range, colour, planned]), [
    [null, 510, 510, 2, [110, 110, 110], false],
    [1, 500, 500, 3, [106, 59, 180], true],
    [2, 520, 500, 2, [51, 154, 63], true],
  ]);
});

test('draws only the marks that reach a sector: every field in range, then the numbered host', () => {
  const marks = mapMarks(plan, QUALITY);
  const calls = [];
  const context = new Proxy({}, { get: (target, key) => (typeof key === 'string' && /Rect|Text/.test(key) ? (...args) => calls.push([key, ...args]) : target[key]), set: (target, key, value) => { target[key] = value; return true; } });
  drawMarks(context, marks, { sector: { x: 495, y: 495, size: 20 }, field: [53, 38], toPixel: (x, y) => [(x - 495) * 53, (y - 495) * 38] });
  const fills = calls.filter(([name, , , width]) => name === 'fillRect' && width === 53);
  assert.equal(fills.length, 29 + 13, 'relic 1 (range 3) and the fixed relic (range 2) reach this sector; relic 2 does not');
  assert.ok(calls.some(([name, text]) => name === 'fillText' && text === '1'));
  assert.ok(!calls.some(([name, text]) => name === 'fillText' && text === '2'));
});

test('the legend lists each change with a button to centre the map and an Open ↗ link for the second click', () => {
  const marks = mapMarks(plan, QUALITY);
  const window = new Window({ url: 'https://en158.example/game.php?village=1&screen=map' });
  window.document.body.innerHTML = renderMapLegend(plan, marks, { location: window.location });
  const items = [...window.document.querySelectorAll('[data-legend] li')];
  assert.equal(items.length, 2);
  const village = items[0].querySelector('a[href*="screen=info_village"]');
  assert.equal(new URL(village.href).searchParams.get('id'), '10', 'the village name links to the village');
  assert.equal(village.textContent, 'Village 10 (500|500)');
  assert.equal(items[0].querySelector('a[data-focus]').dataset.focus, '500|500', '⌖ centres the map');
  assert.equal(window.document.querySelector('button'), null, 'no buttons in the list');
  assert.equal(new URL(items[0].querySelector('a[data-open-relics]').href).hash, '#tw-relic=equip:1:10');
  assert.equal(items[1].querySelector('a[data-open-relics]'), null, 'nothing to do for Keep');
  assert.equal(new URL(window.document.querySelector('[data-removed] a[data-open-relics]').href).hash, '#tw-relic=remove:5:14');
  assert.match(window.document.querySelector('.rp-note').textContent, /Grey: 1 relics staying put/);
  assert.match(window.document.querySelector('[data-summary]').textContent, /Relic slots: 1 staying put, 2 planned, 8 in all\./);
});
