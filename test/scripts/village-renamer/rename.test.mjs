import test from 'node:test';
import assert from 'node:assert/strict';
import { renameVillage } from '../../../src/scripts/village-renamer/rename.mjs';

test('sends an encoded rename request and verifies the returned name', async () => {
  const calls = [];
  const send = async (url, options) => {
    calls.push({ url, options });
    return { ok: true, json: async () => ({ response: { text: '0001 Orbit City (406|505) K54', raw: '0001 Orbit City' } }) };
  };
  const result = await renameVillage({ id: '7193', name: '0001 Orbit City', token: 'test-token', send });
  assert.deepEqual(result, { id: '7193', name: '0001 Orbit City' });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, '/game.php?village=7193&screen=main&ajaxaction=change_name');
  assert.equal(calls[0].options.method, 'POST');
  assert.equal(calls[0].options.body.toString(), 'text=0001+Orbit+City&h=test-token');
  assert.equal(calls[0].options.headers['TribalWars-Ajax'], '1');
});

test('encodes special characters in names and tokens', async () => {
  let body;
  const send = async (_url, options) => {
    body = options.body;
    return { ok: true, json: async () => ({ response: { raw: 'Oak & Elm + 1' } }) };
  };
  await renameVillage({ id: '2', name: 'Oak & Elm + 1', token: 'test&token', send });
  assert.equal(body.toString(), 'text=Oak+%26+Elm+%2B+1&h=test%26token');
});

test('rejects invalid input without sending a request', async () => {
  const send = () => { throw new Error('Unexpected request'); };
  await assert.rejects(renameVillage({ id: '1&screen=x', name: 'Name', token: 'test', send }), /Invalid village ID/);
  await assert.rejects(renameVillage({ id: '1', name: ' ', token: 'test', send }), /Invalid village name/);
  await assert.rejects(renameVillage({ id: '1', name: 'Name', token: '', send }), /Missing security token/);
  await assert.rejects(renameVillage({ id: '1', name: 'Name', token: 'test' }), /transport is required/);
});

test('rejects failed, malformed, and unconfirmed responses without retrying', async () => {
  const responses = [
    { ok: false, status: 403 },
    { ok: true, json: async () => { throw new Error('Invalid JSON'); } },
    { ok: true, json: async () => ({ error: 'Rejected' }) },
    { ok: true, json: async () => ({ response: { raw: 'Different name' } }) },
  ];
  for (const response of responses) {
    let calls = 0;
    await assert.rejects(renameVillage({ id: '1', name: 'Name', token: 'test', send: async () => { calls += 1; return response; } }), /verify the village before retrying/);
    assert.equal(calls, 1);
  }
});

test('reports uncertain network failures without retrying', async () => {
  let calls = 0;
  const send = async () => { calls += 1; throw new Error('Connection lost'); };
  await assert.rejects(renameVillage({ id: '1', name: 'Name', token: 'test', send }), /verify the village before retrying/);
  assert.equal(calls, 1);
});