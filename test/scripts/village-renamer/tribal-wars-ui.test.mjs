import test from 'node:test';
import assert from 'node:assert/strict';
import { Window } from 'happy-dom';
import { mountTribalWarsDialog, notifyTribalWarsUI } from '../../../src/scripts/village-renamer/tribal-wars-ui.mjs';

test('mounts game content with Dialog.show and closes with Dialog.close', () => {
  const window = new Window();
  const calls = [];
  window.Dialog = {
    show(title, html) {
      calls.push(['show', title]);
      window.document.body.insertAdjacentHTML('afterbegin', html);
    },
    close() { calls.push(['close']); },
  };
  const dialog = mountTribalWarsDialog(window.document, { title: 'Renamer', content: '<p>Settings</p>' });
  assert.equal(dialog.gameManaged, true);
  assert.match(dialog.element.textContent, /Settings/);
  dialog.close();
  assert.deepEqual(calls, [['show', 'Renamer'], ['close']]);
  assert.equal(window.document.getElementById('village-renamer-preview'), null);
});

test('uses a native dialog when Tribal Wars Dialog is unavailable', () => {
  const window = new Window();
  const dialog = mountTribalWarsDialog(window.document, { title: 'Renamer', content: '<p>Settings</p>' });
  assert.equal(dialog.gameManaged, false);
  assert.equal(dialog.element.tagName, 'DIALOG');
  assert.equal(dialog.element.open, true);
  dialog.close();
  assert.equal(window.document.getElementById('village-renamer-preview'), null);
});

test('closes the Tribal Wars popup and fails clearly if its content is not mounted', () => {
  const window = new Window();
  let closed = 0;
  window.Dialog = { show() {}, close() { closed += 1; } };
  assert.throws(() => mountTribalWarsDialog(window.document, { title: 'Renamer', content: '' }), /did not open/);
  assert.equal(closed, 1);
});

test('routes available success and error messages to Tribal Wars UI helpers', () => {
  const window = new Window();
  const calls = [];
  window.UI = {
    SuccessMessage(message) { calls.push(['success', message]); },
    ErrorMessage(message) { calls.push(['error', message]); },
  };
  assert.equal(notifyTribalWarsUI(window.document, 'success', 'Done'), true);
  assert.equal(notifyTribalWarsUI(window.document, 'error', 'Failed'), true);
  assert.equal(notifyTribalWarsUI(window.document, 'info', 'Working'), false);
  assert.deepEqual(calls, [['success', 'Done'], ['error', 'Failed']]);
});

test('ignores unavailable or failing Tribal Wars UI helpers', () => {
  const window = new Window();
  assert.equal(notifyTribalWarsUI(window.document, 'success', 'Done'), false);
  window.UI = { SuccessMessage() { throw new Error('Unavailable'); } };
  assert.equal(notifyTribalWarsUI(window.document, 'success', 'Done'), false);
});
