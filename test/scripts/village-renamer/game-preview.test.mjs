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
  const update = () => form.dispatchEvent(new window.Event('input', { bubbles: true }));
  assert.deepEqual(names(panel), ['Foobar', 'Foobar']);
  form.elements.mode.value = 'numbered';
  update();
  assert.deepEqual(names(panel), ['0001 Foobar', '0002 Foobar']);
  form.elements.mode.value = 'unique';
  form.elements.names.value = 'Oak\nElm';
  form.elements.numbered.checked = true;
  update();
  assert.deepEqual(names(panel), ['0001 Oak', '0002 Elm']);
  form.elements.names.value = 'Oak';
  update();
  assert.deepEqual(names(panel), []);
  assert.match(panel.querySelector('[role=alert]').textContent, /one distinct name per village/);
  assert.equal(requests, 0);
  assert.equal(window.document.querySelectorAll('.quickedit-vn').length, 2);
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