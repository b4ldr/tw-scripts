import test from 'node:test';
import assert from 'node:assert/strict';
import { runInThisContext } from 'node:vm';
import { gameMap, gameRelicSystem } from '../../src/shared/game-globals.mjs';
import { readGameRelics } from '../../src/shared/relic-actions.mjs';

test('finds RelicSystem declared with a top-level let, as the game does, though it is not on window', () => {
  // The game's RelicSystem.js starts with `let RelicSystem;`: a global name, but no window property.
  runInThisContext('let RelicSystem = { Inventory: { village_id: 7, all_relics: [], village_relic: null, can_equip: true } };');
  assert.equal(globalThis.RelicSystem, undefined);
  assert.equal(gameRelicSystem(globalThis).Inventory.village_id, 7);
  assert.equal(readGameRelics(globalThis).villageId, '7');
});

test('finds TWMap the same way, and prefers an injected window\'s own property', () => {
  runInThisContext('const TWMap = { tileSize: [53, 38] };');
  assert.deepEqual(gameMap(globalThis).tileSize, [53, 38]);
  const injected = { TWMap: { tileSize: [1, 1] }, RelicSystem: { Inventory: 'mock' } };
  assert.deepEqual(gameMap(injected).tileSize, [1, 1]);
  assert.equal(gameRelicSystem(injected).Inventory, 'mock');
  assert.equal(gameRelicSystem({}), undefined, 'an injected window never reaches the real page\'s names');
});
