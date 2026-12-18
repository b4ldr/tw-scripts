import test from 'node:test';
import assert from 'node:assert/strict';
import { Window } from 'happy-dom';
import { createBackupStore } from '../../../src/scripts/village-renamer/backup-store.mjs';

const villages = [{ id: '1', name: 'Original', proposedName: 'New' }];

test('stores separate backups and retrieves them after creating a new store', () => {
  const window = new Window({ url: 'https://world.example/' });
  let index = 0;
  const store = createBackupStore(window.localStorage, window.location.origin, { createId: () => String(++index), now: () => `2026-01-0${index}T00:00:00.000Z` });
  store.save(villages);
  store.save([{ ...villages[0], name: 'Later' }]);
  const backups = createBackupStore(window.localStorage, window.location.origin).list();
  assert.deepEqual(backups.map((backup) => backup.villages[0].name), ['Later', 'Original']);
  assert.equal(backups[0].world, 'https://world.example');
});

test('stores an optional trimmed backup name and leaves unnamed backups compatible', () => {
  const window = new Window({ url: 'https://world.example/' });
  let index = 0;
  const store = createBackupStore(window.localStorage, window.location.origin, { createId: () => String(++index), now: () => `2026-01-0${index}T00:00:00.000Z` });
  const namedKey = store.save(villages, '  Before expansion  ');
  const unnamedKey = store.save(villages);
  assert.equal(store.get(namedKey).name, 'Before expansion');
  assert.equal(store.get(unnamedKey).name, undefined);
  assert.deepEqual(store.list().map((backup) => backup.name ?? ''), ['', 'Before expansion']);
});

test('deletes only an available backup belonging to this world', () => {
  const window = new Window({ url: 'https://world.example/' });
  const storage = window.localStorage;
  const store = createBackupStore(storage, window.location.origin, { createId: () => 'current' });
  const otherWorld = createBackupStore(storage, 'https://other.example', { createId: () => 'other' });
  const key = store.save(villages, 'Snapshot');
  const otherKey = otherWorld.save(villages);
  assert.equal(store.delete(otherKey), false);
  assert.equal(store.delete(key), true);
  assert.equal(store.get(key), null);
  assert.equal(store.delete(key), false);
  assert.equal(otherWorld.get(otherKey).villages[0].name, 'Original');
});

test('caps backup names and rejects non-text names', () => {
  const window = new Window({ url: 'https://world.example/' });
  const store = createBackupStore(window.localStorage, window.location.origin, { createId: () => 'named' });
  const key = store.save(villages, 'A'.repeat(80));
  assert.equal(store.get(key).name.length, 60);
  assert.throws(() => store.save(villages, null), /must be text/);
});

test('never overwrites an existing backup or unrelated storage', () => {
  const window = new Window({ url: 'https://world.example/' });
  window.localStorage.setItem('other', 'keep');
  const store = createBackupStore(window.localStorage, window.location.origin, { createId: () => 'fixed' });
  store.save(villages);
  assert.throws(() => store.save([{ ...villages[0], name: 'Changed' }]), /Could not save/);
  assert.equal(store.list()[0].villages[0].name, 'Original');
  assert.equal(window.localStorage.getItem('other'), 'keep');
});

test('fails closed on unavailable storage or failed readback', () => {
  const unavailable = { getItem: () => null, setItem: () => { throw new Error('Quota exceeded'); } };
  assert.throws(() => createBackupStore(unavailable, 'https://world.example', { createId: () => '1' }).save(villages), /No villages were renamed/);
  const unreadable = { getItem: () => null, setItem: () => {} };
  assert.throws(() => createBackupStore(unreadable, 'https://world.example', { createId: () => '1' }).save(villages), /No villages were renamed/);
});

test('ignores malformed and other-world records without deleting them', () => {
  const window = new Window({ url: 'https://world.example/' });
  const storage = window.localStorage;
  storage.setItem('village-renamer:backup:v1:bad', '{');
  createBackupStore(storage, 'https://other.example', { createId: () => 'other' }).save(villages);
  assert.deepEqual(createBackupStore(storage, window.location.origin).list(), []);
  assert.equal(storage.length, 2);
});
