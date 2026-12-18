import test from 'node:test';
import assert from 'node:assert/strict';
import { Window } from 'happy-dom';
import { mountGamePreview } from '../../../src/scripts/village-renamer/game-preview.mjs';
import { mountCanary } from '../../../src/scripts/village-renamer/canary-ui.mjs';

function setup({ confirm = () => true, send = async (_url, options) => ({ ok: true, json: async () => ({ response: { raw: options.body.get('text') } }) }), getToken = () => 'mock-token' } = {}) {
  const window = new Window({ url: 'https://example.test/game.php?screen=overview_villages' });
  window.document.body.innerHTML = `<span class="quickedit-vn" data-id="1" data-length="32"><span class="quickedit-label" data-text="First">First (430|414) K44</span></span><span class="quickedit-vn" data-id="2" data-length="32"><span class="quickedit-label" data-text="Second">Second (406|505) K54</span></span>`;
  const panel = mountGamePreview(window.document);
  const section = mountCanary(window.document, panel, { getToken, send, confirm });
  return { window, panel, section };
}

test('requires a selection and confirmation before sending one request', async () => {
  const calls = [];
  const { section } = setup({ send: async (url, options) => { calls.push(url); return { ok: true, json: async () => ({ response: { raw: options.body.get('text') } }) }; } });
  section.querySelector('[data-rename]').click();
  await new Promise(setImmediate);
  assert.match(section.querySelector('[data-result]').textContent, /Select one village/);
  assert.equal(calls.length, 0);
  section.querySelector('[data-village]').value = '2';
  section.querySelector('[data-rename]').click();
  await new Promise(setImmediate);
  assert.equal(calls.length, 1);
  assert.match(calls[0], /village=2&/);
  assert.match(section.querySelector('[data-result]').textContent, /Second -> Foobar/);
  assert.equal(section.querySelector('[data-rename]').disabled, true);
});

test('reports successful canary renames through Tribal Wars UI messages', async () => {
  const { window, section } = setup();
  const messages = [];
  window.UI = { SuccessMessage(message) { messages.push(message); } };
  section.querySelector('[data-village]').value = '2';
  section.querySelector('[data-rename]').click();
  await new Promise(setImmediate);
  assert.equal(messages.length, 1);
  assert.match(messages[0], /Confirmed: Second -> Foobar/);
});

test('cancellation sends nothing and permits another selection', async () => {
  let calls = 0;
  const { section } = setup({ confirm: () => false, send: () => { calls += 1; } });
  section.querySelector('[data-village]').value = '1';
  section.querySelector('[data-rename]').click();
  await new Promise(setImmediate);
  assert.match(section.querySelector('[data-result]').textContent, /Cancelled/);
  assert.equal(calls, 0);
  assert.equal(section.querySelector('[data-rename]').disabled, false);
});

test('rejects stale village data and names longer than the page limit', async () => {
  for (const change of ['stale', 'length']) {
    let calls = 0;
    let state;
    state = setup({ confirm: () => { if (change === 'stale') state.window.document.querySelector('.quickedit-label').setAttribute('data-text', 'Changed'); return true; }, send: () => { calls += 1; } });
    state.section.querySelector('[data-village]').value = '1';
    if (change === 'length') state.panel.querySelector('[name=name]').value = 'A'.repeat(33);
    state.section.querySelector('[data-rename]').click();
    await new Promise(setImmediate);
    assert.match(state.section.querySelector('[data-result]').textContent, change === 'stale' ? /village list changed/i : /exceeds the displayed limit/);
    assert.equal(calls, 0);
  }
});

test('locks the action after an uncertain request without retrying', async () => {
  let calls = 0;
  const { section } = setup({ send: async () => { calls += 1; throw new Error('Offline'); } });
  section.querySelector('[data-village]').value = '1';
  section.querySelector('[data-rename]').click();
  await new Promise(setImmediate);
  assert.match(section.querySelector('[data-result]').textContent, /verify the village before retrying/);
  assert.equal(section.querySelector('[data-rename]').disabled, true);
  assert.equal(calls, 1);
});

test('rejects a page URL change during confirmation', async () => {
  let calls = 0;
  let state;
  state = setup({ confirm: () => { state.window.history.pushState(null, '', '?screen=overview_villages&page=2'); return true; }, send: () => { calls += 1; } });
  state.section.querySelector('[data-village]').value = '1';
  state.section.querySelector('[data-rename]').click();
  await new Promise(setImmediate);
  assert.match(state.section.querySelector('[data-result]').textContent, /page changed/i);
  assert.equal(calls, 0);
});

test('force reapplies an unchanged name for the selected village', async () => {
  let calls = 0;
  let forced = false;
  const { panel, section } = setup({ confirm: (_village, options) => { forced = options.force; return true; }, send: async (_url, options) => { calls += 1; return { ok: true, json: async () => ({ response: { raw: options.body.get('text') } }) }; } });
  panel.querySelector('[name=name]').value = 'First';
  panel.querySelector('[name=force]').checked = true;
  section.querySelector('[data-village]').value = '1';
  section.querySelector('[data-rename]').click();
  await new Promise(setImmediate);
  assert.equal(forced, true);
  assert.equal(calls, 1);
});

test('does not rename a selected village waiting for another name', async () => {
  let calls = 0;
  const { panel, section } = setup({ send: () => { calls += 1; } });
  panel.querySelector('[name=mode]').value = 'unique';
  panel.querySelector('[name=names]').value = 'Oak';
  section.querySelector('[data-village]').value = '2';
  section.querySelector('[data-rename]').click();
  await new Promise(setImmediate);
  assert.match(section.querySelector('[data-result]').textContent, /waiting for a name/);
  assert.equal(calls, 0);
});
