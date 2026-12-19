import test from 'node:test';
import assert from 'node:assert/strict';
import { Window } from 'happy-dom';
import { mountMockBulk } from '../../../test-site/mock-bulk.mjs';

function setup(host = 'localhost') {
  const window = new Window({ url: `http://${host}:8765/test-site/village-renamer-test.html` });
  window.document.body.innerHTML = `<select id="mock-outcome"><option value="success">Success</option><option value="server">Server</option><option value="network">Network</option></select><table><tbody id="mock-state"></tbody></table>${['1', '2', '3'].map((id) => `<span class="quickedit-vn" data-id="${id}" data-length="32"><span class="quickedit-label" data-text="Old ${id}">Old ${id} (430|414) K44</span></span>`).join('')}`;
  window.fetch = () => { throw new Error('Unexpected network request'); };
  return window;
}

test('uses the bulk interface with a local-only simulated transport', async () => {
  const window = setup();
  const { section } = mountMockBulk(window.document, { confirm: () => true, wait: async () => {} });
  section.querySelector('[data-backup]').click();
  const backup = JSON.parse(window.localStorage.getItem(section.querySelector('[data-backup-list]').value));
  section.querySelector('[data-apply]').click();
  await new Promise(setImmediate);
  assert.deepEqual(backup.villages.map((village) => village.name), ['Old 1', 'Old 2', 'Old 3']);
  assert.deepEqual([...window.document.querySelectorAll('#mock-state tr td:nth-child(2)')].map((cell) => cell.textContent), ['0001 Foobar', '0002 Foobar', '0003 Foobar']);
  assert.match(section.querySelector('[data-result]').textContent, /All requests confirmed/);
});

test('simulates a failure on the second request and leaves later villages unchanged', async () => {
  const window = setup();
  window.document.querySelector('#mock-outcome').value = 'server';
  const { section } = mountMockBulk(window.document, { confirm: () => true, wait: async () => {} });
  section.querySelector('[data-backup]').click();
  section.querySelector('[data-apply]').click();
  await new Promise(setImmediate);
  assert.deepEqual([...window.document.querySelectorAll('#mock-state tr td:nth-child(2)')].map((cell) => cell.textContent), ['0001 Foobar', 'Old 2', 'Old 3']);
  assert.match(section.querySelector('[data-results]').textContent, /Old 3 -> 0003 Foobar \[3\]: pending/);
});

test('refuses to mount on a non-local host', () => {
  const window = setup('example.test');
  assert.throws(() => mountMockBulk(window.document), /only on localhost/);
});

test('reloads simulated names and restores the original names from local storage', async () => {
  const window = setup();
  const first = mountMockBulk(window.document, { confirm: () => true, wait: async () => {} });
  first.section.querySelector('[data-backup]').click();
  first.section.querySelector('[data-apply]').click();
  await new Promise(setImmediate);
  first.panel.remove();

  const reopened = mountMockBulk(window.document, { confirm: () => true, wait: async () => {} });
  assert.deepEqual([...window.document.querySelectorAll('.quickedit-label')].map((label) => label.getAttribute('data-text')), ['0001 Foobar', '0002 Foobar', '0003 Foobar']);
  reopened.section.querySelector('[data-preview-restore]').click();
  assert.equal(reopened.section.querySelector('[data-restore-preview]').hidden, false);
  reopened.section.querySelector('[data-restore]').click();
  await new Promise(setImmediate);
  assert.deepEqual([...window.document.querySelectorAll('#mock-state tr td:nth-child(2)')].map((cell) => cell.textContent), ['Old 1', 'Old 2', 'Old 3']);
  assert.match(reopened.section.querySelector('[data-result]').textContent, /Restore requests confirmed/);
});

test('skips matching simulated villages unless force is selected', async () => {
  const window = setup();
  const first = mountMockBulk(window.document, { confirm: () => true, wait: async () => {} });
  first.section.querySelector('[data-apply]').click();
  await new Promise(setImmediate);
  first.panel.remove();

  let confirmed = 0;
  const reopened = mountMockBulk(window.document, { confirm: (changes) => { confirmed = changes.length; return true; }, wait: async () => {} });
  reopened.section.querySelector('[data-apply]').click();
  await new Promise(setImmediate);
  assert.match(reopened.section.querySelector('[data-result]').textContent, /No names need changing/);
  assert.equal(confirmed, 0);
  reopened.panel.querySelector('[name=force]').checked = true;
  reopened.section.querySelector('[data-apply]').click();
  await new Promise(setImmediate);
  assert.equal(confirmed, 3);
  assert.match(reopened.section.querySelector('[data-result]').textContent, /All requests confirmed/);
});