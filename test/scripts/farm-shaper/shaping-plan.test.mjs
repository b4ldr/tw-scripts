import test from 'node:test';
import assert from 'node:assert/strict';
import { catapultsNeeded, levelAfterCatapults, ramsNeeded } from '../../../src/scripts/farm-shaper/siege-tables.mjs';
import { createShapingPlan } from '../../../src/scripts/farm-shaper/shaping-plan.mjs';
import { defaultSettings, normalizeSettings } from '../../../src/scripts/farm-shaper/settings.mjs';

const buildings = { main: 5, barracks: 3, smith: 2, place: 1, wood: 12, stone: 11, iron: 10, farm: 4, storage: 8, hide: 2, wall: 3 };

// Rows copied from https://www.attackplanner.co.uk/cats.png: catapults to take a level-Y building down by 1..Y levels.
const CATAPULT_TABLE_ROWS = {
  1: [2],
  4: [3, 7, 11, 15],
  5: [3, 7, 12, 17, 21],
  10: [4, 11, 18, 25, 32, 40, 47, 54, 61, 68],
  20: [9, 26, 43, 59, 76, 93, 110, 127, 143, 160, 177, 194, 211, 227, 244, 261, 278, 295, 312, 328],
  30: [20, 60, 100, 140, 180, 219, 259, 299, 339, 379, 418, 458, 498, 538, 578, 617, 657, 697, 737, 777, 816, 856, 896, 936, 976, 1015, 1055, 1095, 1135, 1175],
};

test('catapult numbers reproduce the published table', () => {
  for (const [level, row] of Object.entries(CATAPULT_TABLE_ROWS)) {
    assert.deepEqual(row.map((_, index) => catapultsNeeded(Number(level), Number(level) - index - 1)), row, `level ${level}`);
  }
  assert.equal(catapultsNeeded(5, 5), 0);
  assert.equal(catapultsNeeded(3, 0, 2), 5);
  assert.throws(() => catapultsNeeded(31, 0), /between 0 and 30/);
});

test('ram numbers match the usual wall table and respect multipliers', () => {
  assert.deepEqual([1, 2, 3, 4, 5, 10, 15, 20].map((wall) => ramsNeeded(wall)), [2, 4, 7, 10, 14, 45, 106, 219]);
  assert.equal(ramsNeeded(20, 0, 1.5), 146);
  assert.equal(ramsNeeded(3, 3), 0);
  assert.throws(() => ramsNeeded(3, 0, 0), /positive/);
  assert.throws(() => ramsNeeded(21), /between 0 and 20/);
});

test('finds the lowest level a number of catapults can reach', () => {
  assert.equal(levelAfterCatapults(10, 12), 8);
  assert.equal(levelAfterCatapults(10, 3), 10);
  assert.equal(levelAfterCatapults(10, 68), 0);
});

test('default settings shape everything except resource buildings and the warehouse', () => {
  const settings = defaultSettings();
  assert.equal(settings.targets.wood, null);
  assert.equal(settings.targets.stone, null);
  assert.equal(settings.targets.iron, null);
  assert.equal(settings.targets.storage, null);
  assert.equal(settings.targets.hide, null);
  assert.equal(settings.targets.barracks, 0);
  assert.equal(settings.targets.main, 1);
  assert.equal(settings.targets.farm, 1);
  assert.equal(settings.targets.wall, 0);
  assert.equal(settings.strategy, 'fewest-catapults');
});

test('normalizes saved settings and never targets below the world minimum', () => {
  const settings = normalizeSettings({ targets: { main: 0, smith: 3, wood: null }, escort: { axe: 5, spy: -1, 'bad key': 3 }, catapultMultiplier: 'x', maxCatapultsPerAttack: 40, ramsWithFirstCatapults: false });
  assert.equal(settings.targets.main, 1);
  assert.equal(settings.targets.smith, 3);
  assert.deepEqual(settings.escort, { axe: 5 });
  assert.equal(settings.catapultMultiplier, 1);
  assert.equal(settings.maxCatapultsPerAttack, 40);
  assert.equal(settings.ramsWithFirstCatapults, false);
  assert.equal(settings.strategy, 'fewest-catapults');
  assert.equal(normalizeSettings({ strategy: 'fewest-attacks' }).strategy, 'fewest-attacks');
  assert.equal(normalizeSettings({ strategy: 'other' }).strategy, 'fewest-catapults');
  assert.deepEqual(normalizeSettings(null), defaultSettings());
});

test('by default plans one level per attack, in priority order, with rams in the first attack', () => {
  const plan = createShapingPlan({ buildings, settings: defaultSettings() });
  assert.deepEqual(plan.waves.map((wave) => [wave.target, wave.from, wave.to, wave.units]), [
    ['barracks', 3, 2, { catapult: 2, ram: 7 }],
    ['barracks', 2, 1, { catapult: 2 }],
    ['barracks', 1, 0, { catapult: 2 }],
    ['smith', 2, 1, { catapult: 2 }],
    ['smith', 1, 0, { catapult: 2 }],
    ['place', 1, 0, { catapult: 2 }],
    ['main', 5, 4, { catapult: 3 }],
    ['main', 4, 3, { catapult: 3 }],
    ['main', 3, 2, { catapult: 2 }],
    ['main', 2, 1, { catapult: 2 }],
    ['farm', 4, 3, { catapult: 3 }],
    ['farm', 3, 2, { catapult: 2 }],
    ['farm', 2, 1, { catapult: 2 }],
  ]);
  assert.deepEqual(plan.waves[0].wall, { from: 3, to: 0 });
  assert.deepEqual(plan.totals, { catapult: 29, ram: 7 });
  assert.deepEqual(plan.skipped.map((item) => item.id).sort(), ['hide', 'iron', 'stone', 'storage', 'wood']);
  assert.deepEqual(plan.warnings, []);
});

test('fewest attacks takes each building to its target in one attack', () => {
  const plan = createShapingPlan({ buildings, settings: normalizeSettings({ strategy: 'fewest-attacks' }) });
  assert.deepEqual(plan.waves.map((wave) => [wave.target, wave.from, wave.to, wave.units]), [
    ['barracks', 3, 0, { catapult: 10, ram: 7 }],
    ['smith', 2, 0, { catapult: 6 }],
    ['place', 1, 0, { catapult: 2 }],
    ['main', 5, 1, { catapult: 17 }],
    ['farm', 4, 1, { catapult: 11 }],
  ]);
  assert.deepEqual(plan.totals, { catapult: 46, ram: 7 });
});

test('can send rams separately, add an escort and follow a custom order', () => {
  const settings = normalizeSettings({ ...defaultSettings(), ramsWithFirstCatapults: false, escort: { axe: 20, archer: 5 }, priority: ['farm', 'main'] });
  const plan = createShapingPlan({ buildings: { wall: 2, main: 3, farm: 2 }, settings, availableUnits: ['axe', 'ram', 'catapult'] });
  assert.deepEqual(plan.waves.map((wave) => [wave.target, wave.units]), [
    [null, { axe: 20, ram: 4 }],
    ['farm', { axe: 20, catapult: 2 }],
    ['main', { axe: 20, catapult: 2 }],
    ['main', { axe: 20, catapult: 2 }],
  ]);
});

test('fewest attacks splits large buildings when catapults per attack are limited', () => {
  const settings = normalizeSettings({ ...defaultSettings(), strategy: 'fewest-attacks', maxCatapultsPerAttack: 20 });
  const plan = createShapingPlan({ buildings: { barracks: 8 }, settings });
  assert.deepEqual(plan.waves.map((wave) => [wave.from, wave.to, wave.catapults]), [[8, 5, 15], [5, 1, 17], [1, 0, 2]]);
  assert.ok(plan.waves.every((wave) => wave.catapults <= 20));
});

test('warns about defenders and buildings that cannot lose a level', () => {
  const settings = normalizeSettings({ ...defaultSettings(), maxCatapultsPerAttack: 5 });
  const plan = createShapingPlan({ buildings: { barracks: 20 }, settings, defenderUnits: { spear: 50, axe: 0 } });
  assert.match(plan.warnings[0], /50 spear/);
  assert.match(plan.warnings[1], /level 20 needs more than 5 catapults/);
  assert.equal(plan.waves.length, 0);
});

test('keeps buildings the player chooses to keep and rejects missing data', () => {
  const settings = normalizeSettings({ targets: { barracks: null, wall: null } });
  const plan = createShapingPlan({ buildings: { barracks: 3, wall: 2 }, settings });
  assert.equal(plan.waves.length, 0);
  assert.deepEqual(plan.skipped.map((item) => item.id).sort(), ['barracks', 'wall']);
  assert.throws(() => createShapingPlan({ buildings: null, settings }), /No scouted buildings/);
});
