import test from 'node:test';
import assert from 'node:assert/strict';
import { clearRelicActionHash, confirmEquipRelic, confirmRemoveRelic, readGameRelics, readRelicActionHash, relicActionHash } from '../../src/shared/relic-actions.mjs';

const raw = (id, villageId = null, extra = {}) => ({ id, name: `Relic ${id}`, quality: 'polished', range: 2, village_id: villageId, main_stat: { name: '+5% wood production' }, sub_stats: [], ...extra });

test('a change travels in the link hash and is read back', () => {
  const hash = relicActionHash({ type: 'equip', relicId: '12', villageId: '3456' });
  assert.equal(hash, '#tw-relic=equip:12:3456');
  assert.deepEqual(readRelicActionHash({ hash }), { type: 'equip', relicId: '12', villageId: '3456' });
  assert.deepEqual(readRelicActionHash({ hash: '#tw-relic=remove:7:8' }), { type: 'remove', relicId: '7', villageId: '8' });
  for (const hash of ['', '#other', '#tw-relic=sell:1:2', '#tw-relic=equip:x:2']) assert.equal(readRelicActionHash({ hash }), null, hash);
});

test('clearing the hash keeps the page and its query', () => {
  const calls = [];
  clearRelicActionHash({ location: { pathname: '/game.php', search: '?village=1&screen=relic_system' }, history: { state: null, replaceState: (...args) => calls.push(args) } });
  assert.deepEqual(calls, [[null, '', '/game.php?village=1&screen=relic_system']]);
});

test('reads the live inventory the game holds', () => {
  const window = { RelicSystem: { Inventory: { village_id: 5, all_relics: [raw(1, 5), raw(2)], village_relic: { id: 1 }, can_equip: false } } };
  const state = readGameRelics(window);
  assert.equal(state.villageId, '5');
  assert.equal(state.villageRelic.id, '1');
  assert.equal(state.relics[1].villageId, null);
  assert.equal(state.canEquip, false);
  assert.throws(() => readGameRelics({}), /Open the relics page, Inventory tab/);
});

test('opens the game\'s own Equip and Remove confirmations, and says so when they are missing', () => {
  const calls = [];
  const send = () => {};
  const window = {
    RelicSystem: { Inventory: { RelicDetailsPanel: { equipRelicClick: (id) => calls.push(['equip', id]) }, VillagePanel: { sendRemoveRelic: send } } },
    RelicSelect: { confirmRemoveRelic: (callback) => calls.push(['remove', callback === send]) },
  };
  confirmEquipRelic(window, '12');
  confirmRemoveRelic(window);
  assert.deepEqual(calls, [['equip', 12], ['remove', true]]);
  assert.throws(() => confirmEquipRelic({}, '1'), /Equip control was not found/);
  assert.throws(() => confirmRemoveRelic({}), /Remove relic control was not found/);
});
