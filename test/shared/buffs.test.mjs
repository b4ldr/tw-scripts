import test from 'node:test';
import assert from 'node:assert/strict';
import { defenceBuffs, parseBuffLine } from '../../src/shared/buffs.mjs';

test('reads unit buff lines as the game words them', () => {
  assert.deepEqual(parseBuffLine('Spear fighter: +30% defense power'), { unit: 'spear', defence: 30, attack: 0 });
  assert.deepEqual(parseBuffLine('  Heavy cavalry: +10% offense and defense power '), { unit: 'heavy', defence: 10, attack: 10 });
  assert.deepEqual(parseBuffLine('Axeman: +5% attack power'), { unit: 'axe', defence: 0, attack: 5 });
  assert.deepEqual(parseBuffLine('Light cavalry: +5% attack power'), { unit: 'light', defence: 0, attack: 5 });
  assert.deepEqual(parseBuffLine('Spear fighter: +2,5% defense power'), { unit: 'spear', defence: 2.5, attack: 0 });
  assert.deepEqual(parseBuffLine('Speerträger: +30% defense power', 'spear'), { unit: 'spear', defence: 30, attack: 0 }, 'the unit can come from the icon');
});

test('reads wall effectiveness and skips other effects', () => {
  assert.deepEqual(parseBuffLine('+9% Wall effectiveness'), { wallEffectiveness: 9 });
  assert.equal(parseBuffLine('+35% wood production'), null);
  assert.equal(parseBuffLine('Scout: +20% stealth'), null);
  assert.equal(parseBuffLine('Dragon: +5% defense power'), null);
});

test('adds up separate defence lines for one unit', () => {
  const buffs = defenceBuffs([
    parseBuffLine('Spear fighter: +10% offense and defense power'),
    parseBuffLine('Spear fighter: +30% defense power'),
    parseBuffLine('Swordsman: +30% defense power'),
    parseBuffLine('Axeman: +5% attack power'),
    parseBuffLine('+9% Wall effectiveness'),
    null,
  ]);
  assert.deepEqual(buffs, { units: { spear: 40, sword: 30 }, wallEffectiveness: 9 });
  assert.deepEqual(defenceBuffs([parseBuffLine('Swordsman: +15% offense and defense power'), parseBuffLine('Swordsman: +30% defense power')]).units, { sword: 45 });
});
