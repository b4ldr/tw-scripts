import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Window } from 'happy-dom';
import { readVillageBuffs, readVillageUnits } from '../../src/shared/village-overview.mjs';

const fixture = await readFile(new URL('../fixtures/shared/village-overview.html', import.meta.url), 'utf8');

function overviewPage(html = fixture) {
  const window = new Window({ url: 'https://world.example/game.php?village=2116&screen=overview' });
  window.document.write(html);
  return window.document;
}

test('reads the troops in the village (own and support) from the Units widget', () => {
  assert.deepEqual(readVillageUnits(overviewPage()), {
    spear: 37989, sword: 11633, axe: 4194, spy: 2495, light: 2006, heavy: 7775, ram: 300, catapult: 140, knight: 1, snob: 15,
  });
});

test('reads the other groups of the widget', () => {
  const document = overviewPage();
  const home = readVillageUnits(document, 'home');
  const support = readVillageUnits(document, 'support');
  assert.deepEqual(support, { spear: 37986, sword: 11631, axe: 24, spy: 2493, heavy: 7775 });
  for (const [unit, count] of Object.entries(readVillageUnits(document))) assert.equal((home[unit] ?? 0) + (support[unit] ?? 0), count, unit);
  assert.deepEqual(readVillageUnits(document, 'moving'), { spear: 47, sword: 92 });
});

test('returns null without the Units widget and refuses unknown groups', () => {
  assert.equal(readVillageUnits(overviewPage('<p>No widget</p>')), null);
  assert.throws(() => readVillageUnits(overviewPage(), 'everyone'), /Unknown unit group/);
});

test('reads the defence buffs from the Active effects widget', () => {
  assert.deepEqual(readVillageBuffs(overviewPage()), { units: { spear: 40, sword: 30 }, wallEffectiveness: 9 });
  assert.equal(readVillageBuffs(overviewPage('<p>No widgets</p>')), null);
});
