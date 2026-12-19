import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { proposeNames } from '../../../src/scripts/village-renamer/naming.mjs';
import { applyRenames } from '../../../src/scripts/village-renamer/rename-workflow.mjs';

const villages = [
  { id: 2, name: 'South' },
  { id: 1, name: 'North' },
  { id: 3, name: 'West' },
];

test('uses the same name for every village without reordering them', () => {
  const result = proposeNames(villages, { mode: 'single', name: ' Foobar ' });
  assert.deepEqual(result.map((village) => village.id), [2, 1, 3]);
  assert.deepEqual(result.map((village) => village.proposedName), ['Foobar', 'Foobar', 'Foobar']);
});

test('numbers villages in their supplied order', () => {
  const result = proposeNames(villages, { mode: 'single', numbered: true, name: 'Foobar' });
  assert.deepEqual(result.map((village) => village.proposedName), ['0001 Foobar', '0002 Foobar', '0003 Foobar']);
});

test('assigns unique names with optional numbering', () => {
  const names = ['Oak', ' Ash ', '', 'Elm'];
  assert.deepEqual(proposeNames(villages, { mode: 'unique', names }).map((village) => village.proposedName), ['Oak', 'Ash', 'Elm']);
  assert.deepEqual(proposeNames(villages, { mode: 'unique', names, numbered: true }).map((village) => village.proposedName), ['0001 Oak', '0002 Ash', '0003 Elm']);
});

test('rejects missing and duplicate names', () => {
  assert.throws(() => proposeNames(villages, { mode: 'single', name: '  ' }), /Enter a village name/);
  assert.throws(() => proposeNames(villages, { mode: 'unique', names: [] }), /at least one unique name/);
  assert.throws(() => proposeNames(villages, { mode: 'unique', names: ['Oak', 'oak', 'Elm'] }), /duplicates/);
  assert.throws(() => proposeNames(villages, { mode: 'unique', names: ['Oak', 'Ash'], force: true }), /Force requires/);
});

test('uses supplied names for the first unnumbered villages and preserves all numbered villages', () => {
  const existing = [{ name: '0000 Jorvik' }, { name: 'New village' }, { name: '0002 Rome' }, { name: 'Another new village' }];
  const result = proposeNames(existing, { mode: 'unique', names: ['Athens'], numbered: true });
  assert.deepEqual(result.map((village) => village.proposedName), ['0000 Jorvik', '0001 Athens', '0002 Rome', 'Another new village']);
  assert.equal(result[3].unassigned, true);
});

test('does not reuse supplied names already held by numbered or unnumbered villages', () => {
  const existing = [{ name: '0001 Rome' }, { name: 'Old name' }, { name: 'Athens' }];
  const result = proposeNames(existing, { mode: 'unique', names: ['Rome', 'Athens', 'Sparta'], numbered: true });
  assert.deepEqual(result.map((village) => village.proposedName), ['0001 Rome', '0002 Sparta', 'Athens']);
  assert.equal(result[2].unassigned, true);
});

test('does not reuse an existing full numbered name as a suggested name', () => {
  const existing = [{ name: '0001 Rome' }, { name: 'New village' }];
  const result = proposeNames(existing, { mode: 'unique', names: ['0001 Rome', 'Rome', 'Athens'], numbered: true });
  assert.deepEqual(result.map((village) => village.proposedName), ['0001 Rome', '0002 Athens']);
});

test('continues incrementally over repeated runs', async () => {
  const original = [{ id: '1', name: '0000 Jorvik' }, { id: '2', name: 'New one' }, { id: '3', name: '0002 Rome' }, { id: '4', name: 'New two' }, { id: '5', name: 'New three' }];
  const first = proposeNames(original, { mode: 'unique', names: ['Athens', 'Sparta'], numbered: true });
  assert.deepEqual(first.map((village) => village.proposedName), ['0000 Jorvik', '0001 Athens', '0002 Rome', '0003 Sparta', 'New three']);
  const afterFirst = first.map((village) => ({ id: village.id, name: village.proposedName }));
  const repeated = proposeNames(afterFirst, { mode: 'unique', names: ['Athens', 'Sparta'], numbered: true });
  const result = await applyRenames({ proposals: repeated, confirm: () => { throw new Error('Unexpected confirmation'); }, rename: () => { throw new Error('Unexpected request'); } });
  assert.equal(result.status, 'unchanged');
  assert.equal(repeated[4].unassigned, true);
  const next = proposeNames(afterFirst, { mode: 'unique', names: ['Delphi'], numbered: true });
  assert.equal(next[4].proposedName, '0004 Delphi');
});

test('requires enough names in unnumbered unique mode when existing villages cannot be identified', () => {
  assert.throws(() => proposeNames([{ name: 'Old' }, { name: 'Another' }], { mode: 'unique', names: ['Oak'] }), /Enable number prefixes/);
});

test('preserves numbered villages and allocates unused numbers in page order', () => {
  const existing = [{ name: 'Old' }, { name: '0001 Foobar' }, { name: '0042 Foobar' }, { name: 'Other' }];
  assert.deepEqual(proposeNames(existing, { mode: 'single', numbered: true, name: 'Foobar' }).map((village) => village.proposedName), ['0002 Foobar', '0001 Foobar', '0042 Foobar', '0003 Foobar']);
  assert.deepEqual(proposeNames(existing, { mode: 'single', numbered: true, name: 'Foobar', force: true }).map((village) => village.proposedName), ['0001 Foobar', '0002 Foobar', '0003 Foobar', '0004 Foobar']);
});

test('preserves unique names already in use before assigning unused names', () => {
  const existing = [{ name: 'Old' }, { name: 'Elm' }, { name: 'Oak' }];
  assert.deepEqual(proposeNames(existing, { mode: 'unique', names: ['Oak', 'Ash', 'Elm'] }).map((village) => village.proposedName), ['Ash', 'Elm', 'Oak']);
  assert.deepEqual(proposeNames(existing, { mode: 'unique', names: ['Oak', 'Ash', 'Elm'], force: true }).map((village) => village.proposedName), ['Oak', 'Ash', 'Elm']);
});

test('preserves only one existing duplicate unique name', () => {
  const existing = [{ name: 'Oak' }, { name: 'oak' }, { name: 'Old' }];
  assert.deepEqual(proposeNames(existing, { mode: 'unique', names: ['Oak', 'Ash', 'Elm'] }).map((village) => village.proposedName), ['Oak', 'Ash', 'Elm']);
});

test('preserves numbered unique names and avoids reusing their numbers', () => {
  const existing = [{ name: 'Old' }, { name: '0001 Elm' }, { name: '0003 Oak' }];
  assert.deepEqual(proposeNames(existing, { mode: 'unique', names: ['Oak', 'Ash', 'Elm'], numbered: true }).map((village) => village.proposedName), ['0002 Ash', '0001 Elm', '0003 Oak']);
});

const realNames = readFileSync(new URL('../../fixtures/village-renamer/village_names.txt', import.meta.url), 'utf8')
  .split(/\r?\n/).map((name) => name.trim()).filter(Boolean);

test('skips matching real-world names and forces all villages when requested', async () => {
  assert.ok(realNames.length > 250);
  const actualVillages = realNames.map((name, index) => ({ id: String(index + 1), name }));
  const target = realNames[0];
  const proposals = proposeNames(actualVillages, { mode: 'single', name: target });
  const renamed = [];
  const result = await applyRenames({ proposals, confirm: () => true, rename: async (village) => { renamed.push(village.id); } });
  assert.equal(result.status, 'completed');
  assert.deepEqual(renamed, actualVillages.filter((village) => village.name !== target).map((village) => village.id));

  const forced = [];
  await applyRenames({ proposals, force: true, confirm: () => true, rename: async (village) => { forced.push(village.id); } });
  assert.equal(forced.length, actualVillages.length);
});

test('uses unused real-world names and numbers while preserving existing matches', () => {
  const numberedNames = realNames.map((name) => ({ name, match: name.match(/^(\d{4,}) (.+)$/) })).filter((entry) => entry.match);
  const uniqueNumbered = [...new Map(numberedNames.map((entry) => [entry.match[2].toLocaleLowerCase(), entry])).values()];
  const names = uniqueNumbered.slice(0, 30).map((entry) => entry.match[2]);
  const matching = uniqueNumbered.slice(0, 5).map((entry) => entry.name);
  const other = realNames.filter((name) => !/^\d{4,} /.test(name)).slice(0, 5);
  assert.equal(matching.length, 5);
  assert.equal(other.length, 5);
  const actualVillages = [...other, ...matching].map((name, index) => ({ id: String(index + 1), name }));

  const proposals = proposeNames(actualVillages, { mode: 'unique', names, numbered: true });
  assert.deepEqual(proposals.slice(5).map((village) => village.proposedName), matching);
  const assignedNames = proposals.map((village) => village.proposedName.replace(/^\d{4,} /, '').toLocaleLowerCase());
  const assignedNumbers = proposals.map((village) => {
    const match = village.proposedName.match(/^(\d{4,}) /);
    assert.ok(match);
    return match[1].replace(/^0+/, '') || '0';
  });
  assert.equal(new Set(assignedNames).size, actualVillages.length);
  assert.equal(new Set(assignedNumbers).size, actualVillages.length);

  const forced = proposeNames(actualVillages, { mode: 'unique', names, numbered: true, force: true });
  assert.deepEqual(forced.map((village) => village.proposedName), names.slice(0, actualVillages.length).map((name, index) => `${String(index + 1).padStart(4, '0')} ${name}`));
});

test('preserves matching numbered names across the full real-world list', () => {
  const actualVillages = realNames.map((name, index) => ({ id: String(index + 1), name }));
  const target = realNames.find((name) => /^\d{4,} /.test(name)).replace(/^\d{4,} /, '');
  const proposals = proposeNames(actualVillages, { mode: 'single', numbered: true, name: target });
  const matching = actualVillages.filter((village) => /^\d{4,} /.test(village.name) && village.name.replace(/^\d{4,} /, '') === target);
  assert.ok(matching.length > 0);
  for (const village of matching) {
    assert.equal(proposals.find((proposal) => proposal.id === village.id).proposedName, village.name);
  }
  assert.ok(proposals.every((village) => village.proposedName.replace(/^\d{4,} /, '') === target));
  const numbers = proposals.map((village) => village.proposedName.match(/^(\d{4,}) /)[1].replace(/^0+/, '') || '0');
  assert.equal(new Set(numbers).size, numbers.length);
});

test('adds one unique name to the first unnumbered real-world village', () => {
  const actualVillages = realNames.map((name, index) => ({ id: String(index + 1), name }));
  const supplied = 'Incremental Example';
  assert.ok(actualVillages.every((village) => village.name.replace(/^\d{4,} /, '').toLocaleLowerCase() !== supplied.toLocaleLowerCase()));
  const usedNumbers = new Set(actualVillages.map((village) => village.name.match(/^(\d{4,}) /)?.[1]).filter(Boolean).map((number) => Number(number)));
  let expectedNumber = 1;
  while (usedNumbers.has(expectedNumber)) expectedNumber += 1;
  const firstUnnumbered = actualVillages.findIndex((village) => !/^\d{4,} /.test(village.name));
  assert.ok(firstUnnumbered >= 0);
  const result = proposeNames(actualVillages, { mode: 'unique', names: [supplied], numbered: true });
  assert.equal(result[firstUnnumbered].proposedName, `${String(expectedNumber).padStart(4, '0')} ${supplied}`);
  assert.equal(result.filter((village) => village.name !== village.proposedName).length, 1);
  assert.ok(result.filter((village) => /^\d{4,} /.test(village.name)).every((village) => village.name === village.proposedName));
  assert.ok(result.some((village) => village.unassigned));
});