import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { nukesToClear, ramPower, simulateBattle, wallBaseDefence, wallInBattle } from '../../src/shared/battle-sim.mjs';

// The in-game simulator's results (see the fixture's `source`), and en158's get_unit_info battle stats.
const cases = JSON.parse(await readFile(new URL('../fixtures/battle-sim/simulator-cases.json', import.meta.url), 'utf8'));
const stat = (attack, defense, defense_cavalry, defense_archer) => ({ attack, defense, defense_cavalry, defense_archer });
const unitStats = {
  spear: stat(10, 15, 45, 20), sword: stat(25, 50, 25, 40), axe: stat(40, 10, 5, 10), spy: stat(0, 2, 1, 2),
  light: stat(130, 30, 40, 30), heavy: stat(150, 200, 80, 180), ram: stat(2, 20, 50, 20), catapult: stat(100, 100, 50, 100),
  knight: stat(150, 250, 400, 150), snob: stat(30, 100, 50, 100), militia: stat(0, 15, 45, 25),
};

const attackerWon = (battle) => JSON.stringify(battle.losses.attacker) !== JSON.stringify(battle.attacker);

for (const battle of cases.battles) {
  test(`matches the game's simulator: ${battle.id}`, () => {
    const buffs = { flag: battle.flag ?? 0, wallEffectiveness: battle.wallEffectiveness ?? 0 };
    const result = simulateBattle(battle.attacker, battle.defender, { wall: battle.wall, luck: battle.luck ?? 0, morale: battle.morale ?? 100, buffs, unitStats });
    assert.equal(result.winner, attackerWon(battle) ? 'attacker' : 'defender');
    assert.deepEqual(result.losses.attacker, { ...battle.attacker, ...battle.losses.attacker });
    assert.deepEqual(result.losses.defender, Object.fromEntries(Object.keys(battle.defender).map((unit) => [unit, battle.losses.defender[unit] ?? 0])));
    if (result.winner === 'defender') assert.equal(result.wallAfter, battle.wallAfter);
  });
}

for (const chain of cases.chains) {
  test(`matches every round of the game's simulator: ${chain.id}`, () => {
    for (const round of chain.rounds) {
      const result = simulateBattle(chain.nuke, round.defender, { wall: round.wall, unitStats });
      assert.deepEqual(result.losses.defender, Object.fromEntries(Object.keys(round.defender).map((unit) => [unit, round.losses.defender[unit] ?? 0])));
      if (result.winner === 'defender') assert.equal(result.wallAfter, round.wallAfter);
      else assert.deepEqual(result.losses.attacker, { ...chain.nuke, ...round.losses.attacker });
    }
  });

  test(`counts the nukes like the game's simulator: ${chain.id}`, () => {
    const count = nukesToClear(chain.defender, chain.nuke, { wall: chain.wall, unitStats, rebuildWall: chain.rebuildWall });
    assert.equal(count.result, 'cleared');
    assert.equal(count.clearedBy, chain.clearedBy);
    assert.deepEqual(count.rounds.map((round) => round.wallBefore), chain.rounds.map((round) => round.wall));
  });
}

test('rams lower the wall in battle by their power, rounded, but never below half', () => {
  assert.equal(wallInBattle(20, 0), 20);
  assert.equal(wallInBattle(20, 50), 18);
  assert.equal(wallInBattle(20, 130), 14);
  assert.equal(wallInBattle(20, 300), 10);
  assert.equal(wallInBattle(19, 300), 9);
  assert.equal(wallInBattle(9, 300), 4);
  assert.equal(ramPower(0, 20), 0);
});

test('interpolates the base defence between the measured wall levels', () => {
  assert.equal(wallBaseDefence(0), 20);
  assert.equal(wallBaseDefence(20), 503);
  assert.equal(wallBaseDefence(3), 216);
});

test('stops when the nuke cannot make progress, or at the limit', () => {
  const stuck = nukesToClear({ spear: 1000 }, { spy: 10 }, { wall: 20, unitStats });
  assert.equal(stuck.result, 'stuck');
  assert.equal(stuck.rounds.length, 1);
  const tired = nukesToClear({ spear: 20000, sword: 20000, heavy: 5000 }, { axe: 6000, light: 3000, ram: 300 }, { wall: 20, unitStats, limit: 3 });
  assert.equal(tired.result, 'limit');
  assert.equal(tired.rounds.length, 3);
});

test('clears an empty village with the first nuke', () => {
  const result = nukesToClear({}, { axe: 6000, light: 3000, ram: 300 }, { wall: 20, unitStats });
  assert.deepEqual([result.result, result.clearedBy], ['cleared', 1]);
});

test('refuses units it has no stats for', () => {
  assert.throws(() => simulateBattle({ axe: 10 }, { archer: 5 }, { wall: 0, unitStats }), /No battle stats for unit "archer"/);
  assert.throws(() => simulateBattle({ dragon: 1 }, {}, { wall: 0, unitStats }), /Unknown unit "dragon"/);
});

test('keeps luck within the game\'s range of -25% to +25%', () => {
  const stack = { spear: 20000, sword: 20000, heavy: 5000 };
  const nuke = { axe: 6000, light: 3000 };
  const worst = simulateBattle(nuke, stack, { wall: 20, luck: -25, unitStats });
  assert.deepEqual(simulateBattle(nuke, stack, { wall: 20, luck: -60, unitStats }).losses, worst.losses);
  assert.ok(nukesToClear(stack, { ...nuke, ram: 300 }, { wall: 20, luck: -25, unitStats }).clearedBy > nukesToClear(stack, { ...nuke, ram: 300 }, { wall: 20, luck: 25, unitStats }).clearedBy);
});

test('keeps morale within 1% to 100%', () => {
  const stack = { spear: 20000, sword: 20000, heavy: 5000 };
  const nuke = { axe: 6000, light: 3000 };
  assert.deepEqual(simulateBattle(nuke, stack, { wall: 20, morale: 150, unitStats }).losses, simulateBattle(nuke, stack, { wall: 20, unitStats }).losses);
  assert.ok(nukesToClear(stack, { ...nuke, ram: 300 }, { wall: 20, morale: 50, unitStats }).clearedBy > nukesToClear(stack, { ...nuke, ram: 300 }, { wall: 20, unitStats }).clearedBy);
});

test('the night factor multiplies the whole defence', () => {
  const day = simulateBattle({ axe: 6000 }, { spear: 5000 }, { wall: 10, unitStats });
  const night = simulateBattle({ axe: 6000 }, { spear: 5000 }, { wall: 10, nightFactor: 2, unitStats });
  assert.equal(night.defence, day.defence * 2);
  assert.equal(night.attack, day.attack);
  assert.throws(() => simulateBattle({ axe: 1 }, {}, { nightFactor: 0.5, unitStats }), /night factor/);
});

test('a unit defence buff boosts that unit\'s defence against every type of attack', () => {
  const plain = simulateBattle({ axe: 6000, light: 3000 }, { spear: 10000, sword: 10000 }, { wall: 20, unitStats });
  const asStats = { ...unitStats, spear: { ...unitStats.spear, defense: 15 * 1.43, defense_cavalry: 45 * 1.43, defense_archer: 20 * 1.43 } };
  const same = simulateBattle({ axe: 6000, light: 3000 }, { spear: 10000, sword: 10000 }, { wall: 20, unitStats: asStats });
  const buffed = simulateBattle({ axe: 6000, light: 3000 }, { spear: 10000, sword: 10000 }, { wall: 20, buffs: { units: { spear: 43 } }, unitStats });
  assert.ok(buffed.defence > plain.defence);
  assert.ok(Math.abs(buffed.defence - same.defence) < 1e-6, 'the same as buffed unit stats');
  assert.throws(() => simulateBattle({ axe: 1 }, {}, { buffs: { flag: -150 }, unitStats }), /flag bonus/);
});
