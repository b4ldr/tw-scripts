import test from 'node:test';
import assert from 'node:assert/strict';
import { applyRenames } from '../../../src/scripts/village-renamer/rename-workflow.mjs';
import { renameVillage } from '../../../src/scripts/village-renamer/rename.mjs';

const proposals = [
  { id: '2', name: 'Old', proposedName: '0001 Oak' },
  { id: '1', name: 'Same', proposedName: 'Same' },
  { id: '3', name: 'Before', proposedName: '0003 Elm' },
];

test('requires confirmation of a snapshot and renames sequentially using the mocked request', async () => {
  const calls = [];
  const send = async (url, options) => {
    calls.push({ url, name: options.body.get('text') });
    return { ok: true, json: async () => ({ response: { raw: options.body.get('text') } }) };
  };
  const result = await applyRenames({
    proposals,
    confirm: async (changes) => {
      assert.deepEqual(changes.map((change) => change.id), ['2', '3']);
      assert.ok(Object.isFrozen(changes) && Object.isFrozen(changes[0]));
      return true;
    },
    rename: (village) => renameVillage({ id: village.id, name: village.proposedName, token: 'test-token', send }),
  });
  assert.equal(result.status, 'completed');
  assert.deepEqual(result.results.map((entry) => entry.status), ['renamed', 'renamed']);
  assert.deepEqual(calls.map((call) => call.name), ['0001 Oak', '0003 Elm']);
  assert.match(calls[0].url, /village=2&/);
  assert.match(calls[1].url, /village=3&/);
});

test('cancellation and unchanged names do not issue any requests', async () => {
  let requests = 0;
  const rename = () => { requests += 1; };
  assert.equal((await applyRenames({ proposals, confirm: () => false, rename })).status, 'cancelled');
  assert.equal((await applyRenames({ proposals: [proposals[1]], confirm: () => { throw new Error('Unexpected confirmation'); }, rename })).status, 'unchanged');
  assert.equal(requests, 0);
});

test('stops at a failed or uncertain response and leaves remaining villages pending', async () => {
  for (const response of [{ ok: false, status: 403 }, null]) {
    let calls = 0;
    const send = async () => {
      calls += 1;
      if (calls === 1) return { ok: true, json: async () => ({ response: { raw: '0001 Oak' } }) };
      if (!response) throw new Error('Connection lost');
      return response;
    };
    const more = [...proposals, { id: '4', name: 'Before', proposedName: '0004 Ash' }];
    const result = await applyRenames({ proposals: more, confirm: () => true, rename: (village) => renameVillage({ id: village.id, name: village.proposedName, token: 'test-token', send }) });
    assert.equal(result.status, 'interrupted');
    assert.deepEqual(result.results.map((entry) => entry.status), ['renamed', 'unconfirmed', 'pending']);
    assert.equal(calls, 2);
  }
});

test('rejects invalid previews before confirmation or requests', async () => {
  let calls = 0;
  await assert.rejects(applyRenames({ proposals: [proposals[0], proposals[0]], confirm: () => { calls += 1; }, rename: () => { calls += 1; } }), /invalid or duplicate/);
  assert.equal(calls, 0);
});

test('stops between requests and leaves unattempted villages pending', async () => {
  let calls = 0;
  const result = await applyRenames({
    proposals,
    confirm: () => true,
    shouldStop: () => calls > 0,
    rename: async () => { calls += 1; },
  });
  assert.equal(result.status, 'stopped');
  assert.equal(calls, 1);
  assert.deepEqual(result.results.map((entry) => entry.status), ['renamed', 'pending']);
});

test('force includes villages whose proposed names already match', async () => {
  const renamed = [];
  const result = await applyRenames({
    proposals,
    force: true,
    confirm: (changes) => { assert.equal(changes.length, 3); return true; },
    rename: async (village) => { renamed.push(village.id); },
  });
  assert.equal(result.status, 'completed');
  assert.deepEqual(renamed, ['2', '1', '3']);
});

test('never renames unassigned villages, even when force is enabled', async () => {
  const renamed = [];
  const result = await applyRenames({
    proposals: [...proposals, { id: '4', name: 'Waiting', proposedName: 'Waiting', unassigned: true }],
    force: true,
    confirm: (changes) => { assert.equal(changes.length, 3); return true; },
    rename: async (village) => { renamed.push(village.id); },
  });
  assert.equal(result.status, 'completed');
  assert.deepEqual(renamed, ['2', '1', '3']);
  await assert.rejects(applyRenames({ proposals: [{ id: '4', name: 'Waiting', proposedName: 'Changed', unassigned: true }], confirm: () => true, rename: () => {} }), /invalid or duplicate/);
});