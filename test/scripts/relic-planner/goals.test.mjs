import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Window } from 'happy-dom';
import { readRelicStatCatalogue } from '../../../src/shared/relics.mjs';
import { RELIC_GOALS, findGoal, resolveGoal } from '../../../src/scripts/relic-planner/goals.mjs';

const window = new Window();
window.document.write(await readFile(new URL('../../fixtures/relic-planner/relic_inventory.html', import.meta.url), 'utf8'));
const catalogue = readRelicStatCatalogue(window.document);

test('every goal item finds its stats in the en158 stat list', () => {
  const attack = resolveGoal('attack', { catalogue });
  assert.deepEqual(attack.items.map((item) => item.id), ['axe', 'light', 'ram', 'catapult'], 'no mounted archer without archers');
  assert.deepEqual(attack.items.map((item) => item.statIds), [['3', '24'], ['5', '26'], ['9', '30'], ['8', '29']]);
  assert.deepEqual(attack.warnings, []);
  const defence = resolveGoal('defence', { catalogue });
  assert.deepEqual(defence.items.map((item) => [item.id, item.statIds]), [['heavy', ['7', '37']], ['sword', ['2', '32']], ['spear', ['1', '31']], ['catapult', ['38']]]);
  assert.deepEqual(resolveGoal('noble', { catalogue }).items[0].statIds, ['43', '44'], 'Noble counts only academy speed and noble costs');
  assert.deepEqual(resolveGoal('troops', { catalogue }).items.map((item) => item.statIds), [['10', '19'], ['11', '20'], ['12', '21']]);
  assert.deepEqual(resolveGoal('resources', { catalogue }).items.map((item) => item.statIds), [['15'], ['14'], ['16']]);
});

test('archer items appear on archer worlds, with a warning when the stat list lacks them', () => {
  const attack = resolveGoal('attack', { catalogue, units: ['spear', 'archer', 'marcher'] });
  assert.deepEqual(attack.items.map((item) => item.id), ['axe', 'light', 'marcher', 'ram', 'catapult']);
  assert.match(attack.warnings[0], /Mounted archer: no matching stat/);
  assert.ok(resolveGoal('defence', { catalogue, units: ['archer'] }).items.some((item) => item.id === 'archer'));
});

test('applies the saved order, switched-off items and weights; default weights count down', () => {
  const plain = resolveGoal('attack', { catalogue });
  assert.deepEqual(plain.items.map((item) => item.weight), [4, 3, 2, 1]);
  assert.ok(plain.items.every((item) => item.enabled));
  const saved = resolveGoal('attack', { catalogue, saved: { order: ['ram', 'axe'], off: ['light'], weights: { ram: 9, axe: -1 } } });
  assert.deepEqual(saved.items.map((item) => item.id), ['ram', 'axe', 'light', 'catapult']);
  assert.equal(saved.items.find((item) => item.id === 'light').enabled, false);
  assert.equal(saved.items[0].weight, 9);
  assert.equal(saved.items[1].weight, 3, 'an invalid weight falls back to the default');
});

test('an unknown goal falls back to Attack', () => {
  assert.equal(findGoal('nope').id, 'attack');
  assert.deepEqual(RELIC_GOALS.map((goal) => goal.id), ['attack', 'defence', 'troops', 'resources', 'noble']);
});
