import test from 'node:test';
import assert from 'node:assert/strict';
import { renameCanary } from '../../../src/scripts/village-renamer/rename-canary.mjs';

const village = { id: '7193', name: 'Old name', proposedName: '0001 Foobar', coordinates: '406|505' };

test('only sends one request after confirming and rechecking the selected village', async () => {
  const steps = [];
  const result = await renameCanary({
    village,
    confirm: (selection) => { steps.push('confirm'); assert.ok(Object.isFrozen(selection)); assert.deepEqual(selection, village); return true; },
    validate: () => { steps.push('validate'); },
    getToken: () => { steps.push('token'); return 'mock-token'; },
    send: async (url, options) => {
      steps.push('send');
      assert.match(url, /village=7193&/);
      assert.equal(options.body.get('text'), '0001 Foobar');
      return { ok: true, json: async () => ({ response: { raw: '0001 Foobar' } }) };
    },
  });
  assert.equal(result.status, 'renamed');
  assert.deepEqual(steps, ['confirm', 'validate', 'token', 'send']);
});

test('cancellation and unchanged names never access a token or send requests', async () => {
  let calls = 0;
  const options = { village, confirm: () => false, validate: () => { calls += 1; }, getToken: () => { calls += 1; }, send: () => { calls += 1; } };
  assert.equal((await renameCanary(options)).status, 'cancelled');
  assert.equal((await renameCanary({ ...options, village: { ...village, proposedName: village.name } })).status, 'unchanged');
  assert.equal(calls, 0);
});

test('refuses a stale selection without requesting a token or sending a request', async () => {
  let calls = 0;
  await assert.rejects(renameCanary({ village, confirm: () => true, validate: () => { throw new Error('Village changed'); }, getToken: () => { calls += 1; }, send: () => { calls += 1; } }), /Village changed/);
  assert.equal(calls, 0);
});

test('does not retry after an uncertain network failure', async () => {
  let calls = 0;
  await assert.rejects(renameCanary({ village, confirm: () => true, validate: () => {}, getToken: () => 'mock-token', send: async () => { calls += 1; throw new Error('Offline'); } }), /verify the village before retrying/);
  assert.equal(calls, 1);
});

test('force reapplies an unchanged name after confirmation', async () => {
  let requests = 0;
  const result = await renameCanary({
    village: { ...village, proposedName: village.name },
    force: true,
    confirm: () => true,
    validate: () => {},
    getToken: () => 'mock-token',
    send: async () => { requests += 1; return { ok: true, json: async () => ({ response: { raw: village.name } }) }; },
  });
  assert.equal(result.status, 'renamed');
  assert.equal(requests, 1);
});

test('does not send an unassigned village, even when forced', async () => {
  let calls = 0;
  const result = await renameCanary({
    village: { ...village, proposedName: village.name, unassigned: true },
    force: true,
    confirm: () => { calls += 1; },
    validate: () => { calls += 1; },
    getToken: () => { calls += 1; },
    send: () => { calls += 1; },
  });
  assert.equal(result.status, 'unassigned');
  assert.equal(calls, 0);
});