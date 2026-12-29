import test from 'node:test';
import assert from 'node:assert/strict';
import { planRelics } from '../../../src/scripts/relic-planner/placement.mjs';
import { AXE, CATALOGUE, LIGHT, item, relic, village } from './helpers.mjs';

const plan = (options) => planRelics({ catalogue: CATALOGUE, items: [AXE, LIGHT], strategy: 'total', scoring: 'strict', keepEquipped: true, ...options });
const hosts = (result) => result.rows.map((row) => row.hostId);

test('the 20% cap sends a second relic to another village', () => {
  const villages = [village(1, 500, 500), village(2, 520, 500)];
  const result = plan({ villages, targets: villages, relics: [relic(1, 'Axeman: +15% offense and defense power'), relic(2, 'Axeman: +15% offense and defense power')] });
  assert.deepEqual(hosts(result).sort(), ['1', '2']);
  assert.deepEqual(result.summary.after.coverage, [30], 'light cavalry is left out: no relic helps it');
  assert.equal(result.summary.after.covered, 2);
});

test('Strict priority lets a small first-item gain beat a large second-item gain', () => {
  const villages = [village(1, 500, 500)];
  const relics = [relic(1, 'Light cavalry: +10% offense and defense power'), relic(2, 'Axeman: +1% attack power')];
  assert.equal(plan({ villages, targets: villages, relics, maxSlots: 1 }).rows[0].relic.id, '2');
  assert.equal(plan({ villages, targets: villages, relics, maxSlots: 1, items: [LIGHT, AXE] }).rows[0].relic.id, '1', 'reordering changes the pick');
  assert.equal(plan({ villages, targets: villages, relics, maxSlots: 1, scoring: 'weights' }).rows[0].relic.id, '1', 'Weights follows the weights');
  const off = plan({ villages, targets: villages, relics, maxSlots: 1, items: [{ ...AXE, enabled: false }, LIGHT] });
  assert.equal(off.rows[0].relic.id, '1', 'a switched-off item counts for nothing');
  assert.equal(off.noGoal.length, 1);
});

test('Balanced lifts the weakest unit first', () => {
  const villages = [village(1, 511, 500), village(2, 510, 500)];
  const relics = [
    relic(1, 'Axeman: +20% offense and defense power', { villageId: 2 }),
    relic(2, 'Light cavalry: +5% offense and defense power'),
    relic(3, 'Axeman: +10% attack power'),
  ];
  const targets = [villages[1]];
  assert.equal(plan({ villages, targets, relics, maxSlots: 2, scoring: 'balanced' }).rows[0].relic.id, '2');
  assert.equal(plan({ villages, targets, relics, maxSlots: 2, scoring: 'strict' }).rows[0].relic.id, '3');
});

test('items no relic can help are left out with a warning', () => {
  const villages = [village(1, 500, 500)];
  const result = plan({ villages, targets: villages, relics: [relic(1, 'Axeman: +5% attack power')], items: [AXE, LIGHT, item('ram', 'Ram', ['9', '30'])], scoring: 'balanced' });
  assert.deepEqual(result.items.map((entry) => entry.id), ['axe']);
  assert.equal(result.warnings.length, 2);
  assert.match(result.warnings[0], /Light cavalry: none of your relics/);
  assert.equal(result.rows.length, 1);
});

test('inactive relics take no slot but their village stays occupied; trade offers are left out', () => {
  const villages = [village(1, 500, 500), village(2, 501, 500)];
  const relics = [
    relic(1, 'Axeman: +10% offense and defense power', { villageId: 1, inactiveUntil: '5:00:00', equippedAt: null }),
    relic(2, 'Axeman: +10% offense and defense power'),
    relic(3, 'Axeman: +10% offense and defense power', { tradeOfferId: '7' }),
  ];
  const result = plan({ villages, targets: villages, relics, maxSlots: 1 });
  assert.deepEqual(hosts(result), ['2']);
  assert.equal(result.slots.fixed, 0);
  assert.deepEqual(result.fixed.map((entry) => [entry.relic.id, entry.state, entry.captured]), [['1', 'inactive', true]]);
  assert.deepEqual(result.trade.map((entry) => entry.id), ['3']);
  assert.deepEqual(result.summary.before.coverage, [0], 'inactive relics give no buff');
});

test('at most 10 relics, one per village', () => {
  const villages = Array.from({ length: 12 }, (_, index) => village(index + 1, 500 + index * 10, 500));
  const relics = Array.from({ length: 12 }, (_, index) => relic(index + 1, 'Axeman: +10% offense and defense power'));
  const result = plan({ villages, targets: villages, relics });
  assert.equal(result.rows.length, 10);
  assert.equal(new Set(hosts(result)).size, 10);
});

test('relics on cooldown or locked never move; equipped relics move only with Keep equipped relics off', () => {
  const villages = [village(1, 500, 500), village(2, 520, 500), village(3, 540, 500)];
  const targets = [villages[1]];
  const relics = [
    relic(1, 'Axeman: +10% offense and defense power', { villageId: 3, cooldown: '10:00:00' }),
    relic(2, 'Axeman: +10% offense and defense power', { villageId: 1 }),
  ];
  const kept = plan({ villages, targets, relics });
  assert.equal(kept.rows.length, 0, 'nothing free to place');
  assert.deepEqual(kept.fixed.map((entry) => [entry.relic.id, entry.state]), [['1', 'cooldown'], ['2', 'equipped']]);
  const moved = plan({ villages, targets, relics, keepEquipped: false });
  assert.deepEqual(moved.rows.map((row) => [row.relic.id, row.action, row.hostId, row.from.id]), [['2', 'move', '2', '1']]);
  assert.deepEqual(moved.fixed.map((entry) => entry.relic.id), ['1']);
});

test('with Keep equipped relics off, a relic already in its best place is kept, not swapped for a twin', () => {
  const villages = [village(1, 500, 500), village(2, 520, 500)];
  const relics = [relic(5, 'Axeman: +10% offense and defense power', { villageId: 2 }), relic(1, 'Axeman: +10% offense and defense power')];
  for (const strategy of ['total', 'coverage', 'greedy']) {
    const result = plan({ villages, targets: [villages[1]], relics, keepEquipped: false, maxSlots: 1, strategy });
    assert.deepEqual(result.rows.map((row) => [row.relic.id, row.action]), [['5', 'keep']], strategy);
  }
});

test('a relic in a poor place is replaced and listed for removal', () => {
  const villages = [village(1, 500, 500), village(2, 520, 500)];
  const relics = [relic(1, 'Ram: +10% damage against buildings', { villageId: 2 }), relic(2, 'Axeman: +10% offense and defense power')];
  const result = plan({ villages, targets: [villages[1]], relics, keepEquipped: false, maxSlots: 1 });
  assert.deepEqual(result.rows.map((row) => [row.relic.id, row.action, row.replaces?.id]), [['2', 'equip', '1']]);
  assert.deepEqual(result.removed.map((entry) => entry.relic.id), ['1']);
});

test('Greedy fills the best village before moving on; Max coverage reaches the most villages', () => {
  // A at 500|500 (with a second host next to it), B far away.
  const villages = [village(1, 500, 500), village(2, 501, 500), village(3, 540, 500)];
  const targets = [villages[0], villages[2]];
  const relics = [relic(1, 'Axeman: +10% offense and defense power'), relic(2, 'Axeman: +10% offense and defense power'), relic(3, 'Axeman: +10% attack power')];
  const greedy = plan({ villages, targets, relics, strategy: 'greedy', maxSlots: 2 });
  assert.deepEqual(hosts(greedy).sort(), ['1', '2'], 'both relics go to A first');
  assert.equal(greedy.summary.after.covered, 1);
  const coverage = plan({ villages, targets, relics, strategy: 'coverage', maxSlots: 2 });
  assert.equal(coverage.summary.after.covered, 2);

  // A cluster of five next to one host, plus a lone village: Max total benefit stacks the cluster.
  const cluster = [village(10, 500, 500), village(11, 501, 500), village(12, 499, 500), village(13, 500, 501), village(14, 500, 499), village(20, 560, 500)];
  const two = [relic(1, 'Axeman: +10% offense and defense power'), relic(2, 'Axeman: +1% offense and defense power')];
  const total = plan({ villages: cluster, targets: cluster, relics: two, maxSlots: 2 });
  const wide = plan({ villages: cluster, targets: cluster, relics: two, maxSlots: 2, strategy: 'coverage' });
  assert.equal(total.summary.after.covered, 5);
  assert.equal(wide.summary.after.covered, 6);
  assert.ok(wide.rows.some((row) => row.hostId === '20'));
});

test('the swap pass never makes a plan worse than where the relics are today', () => {
  const villages = Array.from({ length: 8 }, (_, index) => village(index + 1, 500 + (index % 4) * 3, 500 + Math.floor(index / 4) * 3));
  const relics = [
    relic(1, 'Axeman: +10% offense and defense power', { villageId: 1 }),
    relic(2, 'Light cavalry: +10% offense and defense power', { villageId: 8 }),
    relic(3, 'Axeman: +6% attack power', { subs: [['26', 'Light cavalry: +3% attack power']] }),
  ];
  const result = plan({ villages, targets: villages, relics, keepEquipped: false, scoring: 'balanced', maxSlots: 3 });
  const sum = (values) => values.reduce((a, b) => a + b, 0);
  assert.ok(sum(result.summary.after.coverage) >= sum(result.summary.before.coverage));
  assert.equal(result.rows.length, 3);
});

test('reports what each relic adds and how many targets it covers', () => {
  const villages = [village(1, 500, 500), village(2, 501, 500), village(3, 530, 500)];
  const result = plan({ villages, targets: villages, relics: [relic(1, 'Axeman: +10% offense and defense power', { subs: [['26', 'Light cavalry: +2% attack power']] })] });
  assert.equal(result.rows[0].covered, 2);
  assert.deepEqual(result.rows[0].gains, [20, 4]);
  assert.deepEqual(result.rows[0].adds.map(({ id, value, goal, reach, capped }) => [id, value, goal, reach, capped]), [
    ['3', 10, true, [{ added: 10, villages: 2 }], 0],
    ['26', 2, true, [{ added: 2, villages: 2 }], 0],
  ]);
});

test('a stat that reaches the cap adds less in villages already buffed', () => {
  // The fixed relic in village 3 reaches villages 2 and 3; the new one does best in village 2, reaching all three.
  const villages = [village(1, 500, 500), village(2, 502, 500), village(3, 504, 500)];
  const relics = [relic(1, 'Axeman: +15% offense and defense power', { villageId: 3, cooldown: 3600 }), relic(2, 'Axeman: +10% offense and defense power')];
  const result = plan({ villages, targets: villages, relics, items: [AXE] });
  const row = result.rows.find((entry) => entry.relic.id === '2');
  assert.equal(row.hostId, '2');
  assert.deepEqual(row.adds[0].reach, [{ added: 10, villages: 1 }, { added: 5, villages: 2 }]);
  assert.equal(result.rows[0].action, 'equip');
});

test('no targets or no usable stat: no plan, with a warning', () => {
  const villages = [village(1, 500, 500)];
  const empty = plan({ villages, targets: [], relics: [relic(1, 'Axeman: +10% offense and defense power')] });
  assert.equal(empty.rows.length, 0);
  assert.match(empty.warnings.join(' '), /No target villages/);
  const useless = plan({ villages, targets: villages, relics: [relic(1, '+5% wood production')] });
  assert.equal(useless.rows.length, 0);
  assert.match(useless.warnings.join(' '), /No stat of this goal/);
});

test('lists each target village with its relic and every buff it gets, now and with the plan', () => {
  const villages = [village(1, 500, 500), village(2, 501, 500), village(3, 520, 500)];
  const relics = [
    relic(1, 'Axeman: +12% offense and defense power', { villageId: 1, subs: [['15', '+4% wood production']] }),
    relic(2, 'Axeman: +10% attack power'),
    relic(3, 'Axeman: +20% attack power', { villageId: 3, inactiveUntil: '2026-12-30 10:00:00' }),
  ];
  const result = plan({ villages, targets: villages, relics });
  assert.deepEqual(result.villages.map((row) => [row.village.id, row.relic?.id, row.action]), [['1', '1', 'fixed'], ['2', '2', 'equip']], 'village 3 has only an inactive relic and is left out');
  assert.deepEqual(result.villages[0].stats.map(({ id, label, value, before, goal }) => [id, label, value, before, goal]), [
    ['3', 'Axeman: +x% offense and defense power', 12, 12, true],
    ['24', 'Axeman: +x% attack power', 10, 0, true],
    ['15', '+x% wood production', 4, 4, false],
  ]);
});
