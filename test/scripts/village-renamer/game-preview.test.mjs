import test from 'node:test';
import assert from 'node:assert/strict';
import { Window } from 'happy-dom';
import { mountGamePreview } from '../../../src/scripts/village-renamer/game-preview.mjs';

function createPage() {
  const window = new Window({ url: 'https://example.test/game.php' });
  window.document.body.innerHTML = `
    <span class="quickedit-vn" data-id="12121"><span class="quickedit-label" data-text="Old Village">Old Village (430|414) K44</span></span>
    <span class="quickedit-vn" data-id="7193"><span class="quickedit-label" data-text="Orbit City">Orbit City (406|505) K54</span></span>
  `;
  return window;
}

function names(panel) {
  return [...panel.querySelectorAll('tbody tr td:nth-child(2)')].map((cell) => cell.textContent);
}

test('previews all naming modes in page order without sending requests', () => {
  const window = createPage();
  let requests = 0;
  window.fetch = () => { requests += 1; throw new Error('Unexpected request'); };
  const panel = mountGamePreview(window.document);
  const form = panel.querySelector('form');
  assert.equal(panel.tagName, 'DIALOG');
  assert.equal(panel.open, true);
  assert.equal(form.elements.names.value, '');
  const update = () => form.dispatchEvent(new window.Event('input', { bubbles: true }));
  assert.equal(panel.querySelector('h2').textContent, 'Village Renamer');
  assert.deepEqual([...form.elements.mode.options].map((option) => option.value), ['single', 'unique']);
  assert.equal(form.elements.numbered.checked, true);
  assert.deepEqual(names(panel), ['0001 Foobar', '0002 Foobar']);
  form.elements.numbered.checked = false;
  update();
  assert.deepEqual(names(panel), ['Foobar', 'Foobar']);
  form.elements.numbered.checked = true;
  form.elements.mode.value = 'unique';
  form.elements.names.value = 'Oak\nElm';
  update();
  assert.equal(panel.querySelector('[data-single]').hidden, true);
  assert.equal(form.elements.numbered.closest('[hidden]'), null);
  assert.deepEqual(names(panel), ['0001 Oak', '0002 Elm']);
  form.elements.numbered.checked = false;
  update();
  assert.deepEqual(names(panel), ['Oak', 'Elm']);
  form.elements.numbered.checked = true;
  form.elements.names.value = 'Oak';
  update();
  assert.deepEqual(names(panel), ['0001 Oak', '-']);
  assert.deepEqual([...panel.querySelectorAll('tbody tr td:nth-child(3)')].map((cell) => cell.textContent), ['Rename', 'Waiting for name']);
  assert.equal(panel.querySelector('[role=alert]').hidden, true);
  assert.equal(requests, 0);
  assert.equal(window.document.querySelectorAll('.quickedit-vn').length, 2);
});

test('uses the Tribal Wars Dialog API when it is available', () => {
  const window = createPage();
  const calls = [];
  window.Dialog = {
    show(title, html) {
      calls.push(['show', title]);
      window.document.body.insertAdjacentHTML('afterbegin', html);
    },
    close() {
      calls.push(['close']);
    },
  };
  const panel = mountGamePreview(window.document);
  assert.equal(panel.tagName, 'DIV');
  assert.equal(panel.classList.contains('renamer-game-dialog'), true);
  assert.deepEqual(calls, [['show', 'VillageRenamer']]);
  panel.querySelector('[data-close]').click();
  assert.deepEqual(calls, [['show', 'VillageRenamer'], ['close']]);
  assert.equal(window.document.getElementById('village-renamer-preview'), null);
});

test('prevents duplicate panels and allows reopening after closing', () => {
  const window = createPage();
  const panel = mountGamePreview(window.document);
  assert.throws(() => mountGamePreview(window.document), /already open/);
  panel.querySelector('[data-close]').click();
  assert.equal(window.document.getElementById('village-renamer-preview'), null);
  assert.ok(mountGamePreview(window.document));
});

test('does not open a preview when villages cannot be extracted', () => {
  const window = new Window();
  assert.throws(() => mountGamePreview(window.document), /No villages found/);
  assert.equal(window.document.getElementById('village-renamer-preview'), null);
});

test('shows skipped matches and forced reapplications in the preview', () => {
  const window = createPage();
  const panel = mountGamePreview(window.document);
  const form = panel.querySelector('form');
  form.elements.name.value = 'Old Village';
  form.elements.numbered.checked = false;
  form.dispatchEvent(new window.Event('input', { bubbles: true }));
  assert.deepEqual([...panel.querySelectorAll('tbody tr td:nth-child(3)')].map((cell) => cell.textContent), ['Skip', 'Rename']);
  assert.deepEqual([...panel.querySelectorAll('tbody tr')].map((row) => row.hidden), [true, false]);
  form.elements.showSkipped.checked = true;
  form.dispatchEvent(new window.Event('input', { bubbles: true }));
  assert.deepEqual([...panel.querySelectorAll('tbody tr')].map((row) => row.hidden), [false, false]);
  form.elements.showSkipped.checked = false;
  form.elements.force.checked = true;
  form.dispatchEvent(new window.Event('input', { bubbles: true }));
  assert.deepEqual([...panel.querySelectorAll('tbody tr td:nth-child(3)')].map((cell) => cell.textContent), ['Reapply', 'Rename']);
  assert.deepEqual([...panel.querySelectorAll('tbody tr')].map((row) => row.hidden), [false, false]);
});

test('keeps villages waiting for names visible', () => {
  const window = createPage();
  const panel = mountGamePreview(window.document);
  const form = panel.querySelector('form');
  form.elements.mode.value = 'unique';
  form.elements.names.value = 'Oak';
  form.dispatchEvent(new window.Event('input', { bubbles: true }));
  assert.deepEqual([...panel.querySelectorAll('tbody tr')].map((row) => row.hidden), [false, false]);
  assert.equal(panel.querySelectorAll('tbody tr')[1].cells[2].textContent, 'Waiting for name');
});

test('prevents dismissing the dialog while its close control is disabled', () => {
  const window = createPage();
  const panel = mountGamePreview(window.document);
  panel.querySelector('[data-close]').disabled = true;
  const event = new window.Event('cancel', { cancelable: true });
  assert.equal(panel.dispatchEvent(event), false);
  assert.equal(panel.open, true);
});

test('removes the panel if the browser cannot open the dialog', () => {
  const window = createPage();
  window.HTMLDialogElement.prototype.showModal = () => { throw new Error('Cannot open'); };
  assert.throws(() => mountGamePreview(window.document), /Cannot open/);
  assert.equal(window.document.getElementById('village-renamer-preview'), null);
});
