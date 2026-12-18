import test from 'node:test';
import assert from 'node:assert/strict';
import { prepareRestore } from '../../../src/scripts/village-renamer/restore-preview.mjs';

const current = [
  { id: '2', name: 'New second' },
  { id: '1', name: 'New first' },
  { id: '3', name: 'Not in backup' },
];
const saved = [{ id: '1', name: 'Old first' }, { id: '2', name: 'Old second' }];

test('matches saved names by ID in current page order', () => {
  assert.deepEqual(prepareRestore(current, saved), [
    { id: '2', name: 'New second', proposedName: 'Old second' },
    { id: '1', name: 'New first', proposedName: 'Old first' },
  ]);
});

test('rejects missing villages and malformed or duplicate backups', () => {
  assert.throws(() => prepareRestore(current, [...saved, { id: '4', name: 'Missing' }]), /missing 1 villages/);
  assert.throws(() => prepareRestore(current, []), /does not contain villages/);
  assert.throws(() => prepareRestore(current, [saved[0], saved[0]]), /invalid or duplicate/);
  assert.throws(() => prepareRestore(current, [{ id: '1', name: ' ' }]), /invalid or duplicate/);
  assert.throws(() => prepareRestore(current, [{ id: 'bad', name: 'Old' }]), /invalid or duplicate/);
});