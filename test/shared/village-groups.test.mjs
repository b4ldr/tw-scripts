import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Window } from 'happy-dom';
import { ALL_GROUP_ID, activeGroupId, fetchGroupVillages, parseGroupVillages } from '../../src/shared/village-groups.mjs';

const fixture = JSON.parse(await readFile(new URL('../fixtures/relic-planner/load_villages_from_group.json', import.meta.url), 'utf8'));
const document = new Window().document;

test('reads every village in the group with its coordinates', () => {
  const villages = parseGroupVillages(fixture, document);
  assert.equal(villages.length, 6);
  assert.deepEqual(villages[0], { id: '2001', name: '0001 Village One', x: 500, y: 500, coord: '500|500' });
  assert.equal(villages[3].name, 'Barbarian village', 'your villages with a default name are kept');
  assert.equal(villages[4].name, "Player's village 08", 'HTML entities are decoded');
  assert.ok(villages.some((village) => village.id === '1234'));
});

test('rejects a response without the village list', () => {
  assert.throws(() => parseGroupVillages({ error: 'x' }, document), /could not be read/);
  assert.deepEqual(parseGroupVillages({ response: { html: '<table></table>' } }, document), []);
});

test('the active group comes from game_data, defaulting to all villages', () => {
  assert.equal(activeGroupId({ group_id: '26642' }), '26642');
  assert.equal(activeGroupId({}), ALL_GROUP_ID);
  assert.equal(activeGroupId({ group_id: 'x' }), ALL_GROUP_ID);
});

test('loads a group with a POST that only reads', async () => {
  const requests = [];
  const send = async (url, options) => {
    requests.push({ url, options });
    return { ok: true, json: async () => fixture };
  };
  const villages = await fetchGroupVillages({ send, document, villageId: '1234' });
  assert.equal(villages.length, 6);
  assert.equal(requests[0].url, '/game.php?village=1234&screen=groups&ajax=load_villages_from_group');
  assert.equal(requests[0].options.method, 'POST');
  assert.equal(String(requests[0].options.body), 'group_id=0');
  await fetchGroupVillages({ send, document, groupId: '26642' });
  assert.equal(requests[1].url, '/game.php?screen=groups&ajax=load_villages_from_group');
  assert.equal(String(requests[1].options.body), 'group_id=26642');
  await assert.rejects(fetchGroupVillages({ send: async () => ({ ok: false, status: 500 }), document }), /HTTP 500/);
});
