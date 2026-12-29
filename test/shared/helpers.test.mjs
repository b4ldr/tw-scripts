import test from 'node:test';
import assert from 'node:assert/strict';
import { createJsonStore } from '../../src/shared/json-store.mjs';
import { fieldDistance, formatDuration, parseCoordinateList, parseCoordinates, parseLastCoordinates, travelMinutes } from '../../src/shared/coordinates.mjs';
import { isCatapultTarget, minimumLevel } from '../../src/shared/buildings.mjs';
import { getCurrentVillage, getWorld } from '../../src/shared/game-data.mjs';
import { escapeHtml } from '../../src/shared/tribal-wars-ui.mjs';

function memoryStorage() {
  const values = new Map();
  return {
    get length() { return values.size; },
    key: (index) => [...values.keys()][index] ?? null,
    getItem: (key) => (values.has(key) ? values.get(key) : null),
    setItem: (key, value) => values.set(key, String(value)),
    removeItem: (key) => values.delete(key),
  };
}

test('JSON store namespaces keys, lists its own keys and ignores corrupt values', () => {
  const storage = memoryStorage();
  const store = createJsonStore(storage, 'demo');
  assert.equal(store.set('a', { value: 1 }), true);
  storage.setItem('other:a', '1');
  storage.setItem('demo:v1:broken', '{');
  assert.deepEqual(store.get('a'), { value: 1 });
  assert.equal(store.get('broken', 'fallback'), 'fallback');
  assert.deepEqual(store.keys().sort(), ['a', 'broken']);
  store.remove('a');
  assert.equal(store.get('a'), null);
  assert.throws(() => createJsonStore(storage, 'bad name'), /namespace/);
});

test('JSON store reports storage failures instead of throwing', () => {
  const store = createJsonStore({ getItem() { throw new Error('denied'); }, setItem() { throw new Error('full'); } }, 'demo');
  assert.equal(store.get('a', 0), 0);
  assert.equal(store.set('a', 1), false);
});

test('coordinates are parsed, measured and formatted', () => {
  assert.deepEqual(parseCoordinates('Village (123|456) K41'), { x: 123, y: 456, coord: '123|456' });
  assert.deepEqual(parseLastCoordinates('Name (1|2) with (3|4) K00'), { x: 3, y: 4, coord: '3|4' });
  assert.equal(parseCoordinates('none'), null);
  assert.equal(fieldDistance({ x: 0, y: 0 }, { x: 3, y: 4 }), 5);
  assert.equal(formatDuration(travelMinutes({ x: 0, y: 0 }, { x: 3, y: 4 }, 30)), '2:30:00');
});

test('coordinate lists keep order, drop repeats and ignore separators', () => {
  assert.deepEqual(parseCoordinateList('500|500 501|499\n500|500, 012|034').map((point) => point.coord), ['500|500', '501|499', '12|34']);
  assert.deepEqual(parseCoordinateList(''), []);
  assert.deepEqual(parseCoordinateList(null), []);
});

test('building rules respect world minimums and untargetable buildings', () => {
  assert.equal(minimumLevel('main'), 1);
  assert.equal(minimumLevel('barracks'), 0);
  assert.equal(minimumLevel('main', { main: { min_level: 0 } }), 0);
  assert.equal(isCatapultTarget('hide'), false);
  assert.equal(isCatapultTarget('barracks'), true);
});

test('game data helpers read the current village and world', () => {
  const window = { game_data: { world: 'en140', village: { id: 12, name: 'Home', x: 5, y: 6, coord: '5|6' } }, location: { host: 'en140.example' } };
  assert.deepEqual(getCurrentVillage(window), { id: '12', name: 'Home', x: 5, y: 6, coord: '5|6' });
  assert.equal(getWorld(window), 'en140');
  assert.throws(() => getWorld({}), /inside the game/);
});

test('escapes HTML special characters', () => {
  assert.equal(escapeHtml(`<a href="x">'&'</a>`), '&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;');
});
