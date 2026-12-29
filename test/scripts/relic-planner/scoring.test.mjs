import test from 'node:test';
import assert from 'node:assert/strict';
import { compareScores, itemMaximum, scoreVector } from '../../../src/scripts/relic-planner/scoring.mjs';

const items = [
  { id: 'axe', statIds: ['3', '24'], weight: 3 },
  { id: 'ram', statIds: ['9'], weight: 1 },
];

test('the most an item can reach is the cap for each stat in each village', () => {
  assert.equal(itemMaximum(items[0], 5), 200);
  assert.equal(itemMaximum(items[1], 5), 100);
});

test('Balanced puts the weakest fraction first, then the priority order', () => {
  // axe 40 of 80 (0.5), ram 10 of 40 (0.25) over 2 villages.
  assert.deepEqual(scoreVector([40, 10], items, 2, 'balanced'), [0.25, 0.5, 0.5, 0.25]);
});

test('Weights sums weight × coverage; Strict priority keeps the priority order', () => {
  assert.deepEqual(scoreVector([40, 10], items, 2, 'weights'), [130]);
  assert.deepEqual(scoreVector([40, 10], items, 2, 'strict'), [40, 10]);
  assert.deepEqual(scoreVector([0, 0], [{ statIds: [], weight: 1 }, items[1]], 0, 'balanced'), [0, 0, 0, 0], 'no targets: no division by zero');
});

test('compares from the first number, ignoring rounding noise', () => {
  assert.ok(compareScores([1, 0], [0, 9]) > 0);
  assert.ok(compareScores([1, 2], [1, 3]) < 0);
  assert.equal(compareScores([1, 2], [1, 2 + 1e-12]), 0);
  assert.ok(compareScores([1, 2, 1], [1, 2]) > 0);
});
