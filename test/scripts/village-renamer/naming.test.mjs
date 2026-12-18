import test from 'node:test';
import assert from 'node:assert/strict';
import { proposeNames } from '../../../src/scripts/village-renamer/naming.mjs';

const villages = [
  { id: 2, name: 'South' },
  { id: 1, name: 'North' },
  { id: 3, name: 'West' },
];

test('uses the same name for every village without reordering them', () => {
  const result = proposeNames(villages, { mode: 'same', name: ' Foobar ' });
  assert.deepEqual(result.map((village) => village.id), [2, 1, 3]);
  assert.deepEqual(result.map((village) => village.proposedName), ['Foobar', 'Foobar', 'Foobar']);
});

test('numbers villages in their supplied order', () => {
  const result = proposeNames(villages, { mode: 'numbered', name: 'Foobar' });
  assert.deepEqual(result.map((village) => village.proposedName), ['0001 Foobar', '0002 Foobar', '0003 Foobar']);
});

test('assigns unique names with optional numbering', () => {
  const names = ['Oak', ' Ash ', '', 'Elm'];
  assert.deepEqual(proposeNames(villages, { mode: 'unique', names }).map((village) => village.proposedName), ['Oak', 'Ash', 'Elm']);
  assert.deepEqual(proposeNames(villages, { mode: 'unique', names, numbered: true }).map((village) => village.proposedName), ['0001 Oak', '0002 Ash', '0003 Elm']);
});

test('rejects missing and duplicate names', () => {
  assert.throws(() => proposeNames(villages, { mode: 'same', name: '  ' }), /Enter a village name/);
  assert.throws(() => proposeNames(villages, { mode: 'unique', names: ['Oak', 'Ash'] }), /at least one distinct name/);
  assert.throws(() => proposeNames(villages, { mode: 'unique', names: ['Oak', 'oak', 'Elm'] }), /duplicates/);
});