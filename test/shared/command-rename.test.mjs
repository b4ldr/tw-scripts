import test from 'node:test';
import assert from 'node:assert/strict';
import { MAX_COMMAND_LABEL, renameCommand } from '../../src/shared/command-rename.mjs';

const ok = (body = { response: {} }) => ({ ok: true, json: async () => body });

test('sends the rename the game sends for an incoming command', async () => {
  const calls = [];
  const send = async (url, options) => { calls.push({ url, options }); return ok(); };
  const result = await renameCommand({ id: '12345678', village: '23153', text: '[SNIPE] Ram | sent Dec 20, 03:15:54', token: 'test-token', send });
  assert.deepEqual(result, { id: '12345678', text: '[SNIPE] Ram | sent Dec 20, 03:15:54' });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, '/game.php?village=23153&screen=info_command&ajaxaction=edit_other_comment&id=12345678');
  assert.equal(calls[0].options.method, 'POST');
  assert.equal(calls[0].options.body.toString(), 'text=%5BSNIPE%5D+Ram+%7C+sent+Dec+20%2C+03%3A15%3A54&h=test-token');
  assert.equal(calls[0].options.headers['TribalWars-Ajax'], '1');
});

test('rejects invalid input without sending a request', async () => {
  const send = () => assert.fail('Unexpected request');
  const base = { id: '1', village: '2', text: 'Ram', token: 'test', send };
  await assert.rejects(renameCommand({ ...base, id: '1&screen=x' }), /Invalid command ID/);
  await assert.rejects(renameCommand({ ...base, village: '' }), /Invalid village ID/);
  await assert.rejects(renameCommand({ ...base, text: '  ' }), /label is empty/);
  await assert.rejects(renameCommand({ ...base, text: 'x'.repeat(MAX_COMMAND_LABEL + 1) }), /longer than 255/);
  await assert.rejects(renameCommand({ ...base, token: undefined }), /Missing security token/);
  await assert.rejects(renameCommand({ ...base, send: undefined }), /transport is required/);
});

test('reports failed, malformed and refused responses', async () => {
  const base = { id: '1', village: '2', text: 'Ram', token: 'test' };
  await assert.rejects(renameCommand({ ...base, send: async () => { throw new Error('offline'); } }), /did not complete/);
  await assert.rejects(renameCommand({ ...base, send: async () => ({ ok: false, status: 403 }) }), /HTTP 403/);
  await assert.rejects(renameCommand({ ...base, send: async () => ({ ok: true, json: async () => { throw new Error('html'); } }) }), /not valid JSON/);
  await assert.rejects(renameCommand({ ...base, send: async () => ok({ error: ['Session expired'] }) }), /refused the rename: Session expired/);
});
