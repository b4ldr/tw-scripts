import test from 'node:test';
import assert from 'node:assert/strict';
import { postGameAction } from '../../src/shared/game-request.mjs';

test('encodes a game action and form with Tribal Wars AJAX headers', async () => {
  let request;
  const response = { ok: true };
  const result = await postGameAction({
    send: (url, options) => { request = { url, options }; return response; },
    query: { village: '7', screen: 'main', ajaxaction: 'change_name' },
    form: { text: 'Oak & Elm', h: 'mock-token' },
  });
  assert.equal(result, response);
  assert.equal(request.url, '/game.php?village=7&screen=main&ajaxaction=change_name');
  assert.equal(request.options.method, 'POST');
  assert.equal(request.options.body.toString(), 'text=Oak+%26+Elm&h=mock-token');
  assert.equal(request.options.headers['TribalWars-Ajax'], '1');
  assert.equal(request.options.headers['X-Requested-With'], 'XMLHttpRequest');
});

test('requires an explicitly supplied transport', () => {
  assert.throws(() => postGameAction({ query: {}, form: {} }), /transport is required/);
});