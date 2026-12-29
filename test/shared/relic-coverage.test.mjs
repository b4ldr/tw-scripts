import test from 'node:test';
import assert from 'node:assert/strict';
import { addBuffs, buffGain, cappedTotal, coveredVillages, relicCovers } from '../../src/shared/relic-coverage.mjs';

function grid(size) {
  const villages = [];
  for (let x = -size; x <= size; x += 1) for (let y = -size; y <= size; y += 1) villages.push({ id: `${x}|${y}`, x: 500 + x, y: 500 + y });
  return villages;
}

test('range 2 covers the 13 fields seen on a live map', () => {
  const host = { x: 500, y: 500 };
  const covered = coveredVillages(host, grid(4), 2).map((village) => village.id).sort();
  assert.equal(covered.length, 13);
  assert.ok(covered.includes('0|2') && covered.includes('1|1') && covered.includes('-2|0'));
  assert.ok(!covered.includes('2|1'), 'distance √5 is out of range');
  assert.equal(relicCovers(host, { x: 503, y: 500 }, 3), true);
  assert.equal(coveredVillages(host, grid(4), 3).length, 29);
  assert.equal(coveredVillages(host, grid(4), 4).length, 49);
});

test('buffs stack only on the same stat, each capped at 20%', () => {
  const totals = new Map();
  addBuffs(totals, [{ id: '3', value: 15 }], ['a']);
  assert.equal(buffGain(totals, [{ id: '3', value: 8 }], ['a']), 5, 'only 5% left below the cap');
  assert.equal(buffGain(totals, [{ id: '24', value: 8 }], ['a']), 8, 'another stat has its own cap');
  assert.equal(buffGain(totals, [{ id: '3', value: 8 }, { id: '24', value: 8 }], ['a', 'b']), 5 + 8 + 8 + 8);
  assert.equal(buffGain(totals, [{ id: '3', value: 8 }, { id: '24', value: 8 }], ['a'], new Set(['24'])), 8, 'counts only the given stats');
  addBuffs(totals, [{ id: '3', value: 10 }], ['a']);
  assert.equal(cappedTotal(totals, 'a', '3'), 20);
  addBuffs(totals, [{ id: '3', value: 10 }], ['a'], -1);
  assert.equal(cappedTotal(totals, 'a', '3'), 15, 'raw totals let a relic be taken away again');
  assert.equal(cappedTotal(totals, 'missing', '3'), 0);
});
