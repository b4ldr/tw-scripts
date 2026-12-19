import test from 'node:test';
import assert from 'node:assert/strict';
import { Window } from 'happy-dom';
import { createWorldDataLoader, describeWorld, parseWorldXml } from '../../src/shared/world-config.mjs';
import { createJsonStore } from '../../src/shared/json-store.mjs';

const { DOMParser } = new Window();
const unitXml = '<?xml version="1.0" encoding="UTF-8"?><config><spear><speed>18</speed><pop>1</pop></spear><ram><speed>30.0000000001</speed></ram><catapult><speed>30</speed></catapult><knight><speed>10</speed></knight></config>';
const configXml = '<config><speed>1.5</speed><unit_speed>0.8</unit_speed><game><church>1</church><tech>2</tech></game></config>';
const buildingXml = '<config><main><min_level>1</min_level><max_level>30</max_level></main><wall><min_level>0</min_level></wall></config>';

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

test('parses interface.php XML into nested objects with numbers', () => {
  assert.deepEqual(parseWorldXml(configXml, DOMParser), { speed: 1.5, unit_speed: 0.8, game: { church: 1, tech: 2 } });
  assert.throws(() => parseWorldXml('<config>', DOMParser), /could not be read/);
});

test('describes the world settings scripts need', () => {
  const units = parseWorldXml(unitXml, DOMParser);
  const world = describeWorld({ config: parseWorldXml(configXml, DOMParser), units, buildings: parseWorldXml(buildingXml, DOMParser) });
  assert.equal(world.church, true);
  assert.equal(world.paladin, true);
  assert.equal(world.archers, false);
  assert.equal(world.speed, 1.5);
  assert.deepEqual(world.units, ['spear', 'ram', 'catapult', 'knight']);
});

test('fetches each kind once, caches it per world and refreshes when stale', async () => {
  const storage = memoryStorage();
  const requests = [];
  let time = 0;
  const send = async (url) => {
    requests.push(url);
    const body = url.includes('get_unit_info') ? unitXml : url.includes('get_building_info') ? buildingXml : configXml;
    return { ok: true, status: 200, text: async () => body };
  };
  const loader = createWorldDataLoader({ storage, world: 'en1', send, DOMParser, now: () => time, maxAgeMs: 1000 });
  const all = await loader.loadAll();
  assert.equal(all.buildings.main.min_level, 1);
  assert.equal(requests.length, 3);
  await loader.load('units');
  assert.equal(requests.length, 3);
  const otherSession = createWorldDataLoader({ storage, world: 'en1', send, DOMParser, now: () => time, maxAgeMs: 1000 });
  await otherSession.load('units');
  assert.equal(requests.length, 3);
  time = 5000;
  await otherSession.load('units');
  assert.equal(requests.length, 4);
  assert.ok(createJsonStore(storage, 'tw-scripts:world-data').get('en1:units'));
});

test('reports failed requests', async () => {
  const loader = createWorldDataLoader({ storage: memoryStorage(), world: 'en1', send: async () => ({ ok: false, status: 500 }), DOMParser });
  await assert.rejects(loader.load('config'), /failed \(500\)/);
});
