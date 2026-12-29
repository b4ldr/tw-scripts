import test from 'node:test';
import assert from 'node:assert/strict';
import { formatUnits, listUnits, unitLabel } from '../../src/shared/units.mjs';

test('labels units and summarises a set of units', () => {
  assert.equal(unitLabel('light'), 'LC');
  assert.equal(unitLabel('dragon'), 'dragon');
  assert.equal(formatUnits({ axe: 6000, spy: 0, light: 3000, ram: 300 }), '6000 Axe, 3000 LC, 300 Ram');
  assert.equal(formatUnits({}), '');
  assert.equal(listUnits({ sword: 11633, spy: 0, heavy: 7775 }), 'Sword: 11633, HC: 7775');
  assert.equal(listUnits({}), '');
});
