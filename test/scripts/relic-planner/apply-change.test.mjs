import test from 'node:test';
import assert from 'node:assert/strict';
import { applyRelicChange } from '../../../src/scripts/relic-planner/apply-change.mjs';

const raw = (id, villageId = null, extra = {}) => ({ id, name: `Relic ${id}`, quality: 'polished', range: 2, village_id: villageId, equipped_at: villageId ? '2026-12-01 10:00:00' : null, main_stat: { name: '+5% wood production' }, sub_stats: [], ...extra });

function game({ villageId = 9, relics, canEquip = true }) {
  const calls = [];
  const villageRelic = relics.find((relic) => relic.village_id === villageId);
  const window = {
    location: { pathname: '/game.php', search: `?village=${villageId}&screen=relic_system`, hash: '#tw-relic=x' },
    history: { state: null, replaceState: () => calls.push('cleared') },
    RelicSystem: { Inventory: { village_id: villageId, all_relics: relics, village_relic: villageRelic ? { id: villageRelic.id } : null, can_equip: canEquip, RelicDetailsPanel: { equipRelicClick: (id) => calls.push(`equip ${id}`) }, VillagePanel: { sendRemoveRelic: () => {} } } },
    RelicSelect: { confirmRemoveRelic: () => calls.push('remove') },
  };
  return { window, calls };
}
const equip = (relicId, villageId = '9') => ({ type: 'equip', relicId: String(relicId), villageId });

test('equips into an empty village through the game\'s confirmation', () => {
  const { window, calls } = game({ relics: [raw(1)] });
  assert.equal(applyRelicChange({ window, action: equip(1) }).status, 'equip');
  assert.deepEqual(calls, ['equip 1']);
});

test('a village holding another relic gets Remove first, then Equip on the next click', () => {
  const { window, calls } = game({ relics: [raw(1), raw(2, 9)] });
  const result = applyRelicChange({ window, action: equip(1) });
  assert.equal(result.status, 'remove');
  assert.match(result.message, /First remove Relic 2.*click the quickbar link again to equip Relic 1/);
  assert.deepEqual(calls, ['remove']);
});

test('refuses what the game would refuse, with the reason', () => {
  const cases = [
    [{ relics: [raw(1), raw(2, 9, { remaining_removal_cooldown: 3600 })] }, /Relic 2 is in this village and can't be removed yet: it was equipped less than 24 hours ago/],
    [{ relics: [raw(1), raw(2, 9, { locked_state: 1 })] }, /loyalty is below 100/],
    [{ relics: [raw(1, 4, { remaining_removal_cooldown: 3600 })] }, /Relic 1 can't be moved yet/],
    [{ relics: [raw(1, null, { trade_offer_id: 5 })] }, /offered in a trade/],
    [{ relics: [raw(1)], canEquip: false }, /does not allow equipping.*Remove first/],
  ];
  for (const [setup, message] of cases) {
    const { window, calls } = game(setup);
    const result = applyRelicChange({ window, action: equip(1) });
    assert.equal(result.status, 'error');
    assert.match(result.message, message);
    assert.deepEqual(calls, [], 'nothing opened');
  }
});

test('a relic equipped elsewhere is moved with the game\'s Equip (a move)', () => {
  const { window, calls } = game({ relics: [raw(1, 4)] });
  assert.equal(applyRelicChange({ window, action: equip(1) }).status, 'equip');
  assert.deepEqual(calls, ['equip 1']);
});

test('once the change is made, the next click says so and clears the link', () => {
  const { window, calls } = game({ relics: [raw(1, 9)] });
  const result = applyRelicChange({ window, action: equip(1) });
  assert.equal(result.status, 'done');
  assert.deepEqual(calls, ['cleared']);
});

test('a link for another village changes nothing', () => {
  const { window, calls } = game({ relics: [raw(1)] });
  assert.equal(applyRelicChange({ window, action: equip(1, '10') }).status, 'error');
  assert.deepEqual(calls, []);
});

test('Remove opens the game\'s confirmation only while the relic is still there', () => {
  const there = game({ relics: [raw(2, 9)] });
  assert.equal(applyRelicChange({ window: there.window, action: { type: 'remove', relicId: '2', villageId: '9' } }).status, 'remove');
  assert.deepEqual(there.calls, ['remove']);
  const gone = game({ relics: [raw(2)] });
  assert.equal(applyRelicChange({ window: gone.window, action: { type: 'remove', relicId: '2', villageId: '9' } }).status, 'done');
});
