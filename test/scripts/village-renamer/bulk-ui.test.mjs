import test from 'node:test';
import assert from 'node:assert/strict';
import { Window } from 'happy-dom';
import { mountGamePreview } from '../../../src/scripts/village-renamer/game-preview.mjs';
import { mountBulk } from '../../../src/scripts/village-renamer/bulk-ui.mjs';
import { createBackupStore } from '../../../src/scripts/village-renamer/backup-store.mjs';

function setup(overrides = {}, savedVillages = null) {
  const window = new Window({ url: 'https://example.test/game.php?screen=overview_villages' });
  window.document.body.innerHTML = ['1', '2', '3'].map((id) => `<span class="quickedit-vn" data-id="${id}" data-length="32"><span class="quickedit-label" data-text="Old ${id}">Old ${id} (430|414) K44</span></span>`).join('');
  if (savedVillages) createBackupStore(window.localStorage, window.location.origin).save(savedVillages);
  const panel = mountGamePreview(window.document);
  const calls = [];
  const section = mountBulk(window.document, panel, {
    confirm: () => true,
    getToken: () => 'mock-token',
    wait: async () => {},
    send: async (url, options) => { calls.push(url); return { ok: true, json: async () => ({ response: { raw: options.body.get('text') } }) }; },
    ...overrides,
  });
  return { window, panel, section, calls };
}

test('optionally saves names before confirmed sequential requests', async () => {
  let confirmed = 0;
  const { window, section, calls } = setup({ confirm: (changes) => { confirmed += 1; assert.equal(changes.length, 3); return true; } });
  assert.equal(section.querySelector('[data-apply]').disabled, false);
  section.querySelector('[data-backup]').click();
  const saved = JSON.parse(window.localStorage.getItem(section.querySelector('[data-backup-list]').value));
  assert.deepEqual(saved.villages.map((village) => village.name), ['Old 1', 'Old 2', 'Old 3']);
  assert.equal(calls.length, 0);
  section.querySelector('[data-apply]').click();
  await new Promise(setImmediate);
  assert.equal(confirmed, 1);
  assert.deepEqual(calls.map((url) => new URL(url, 'https://example.test').searchParams.get('village')), ['1', '2', '3']);
  assert.match(section.querySelector('[data-result]').textContent, /All requests confirmed/);
  assert.equal(section.querySelector('[data-apply]').disabled, true);
});

test('cancellation and changing the preview never send a request', async () => {
  const { window, panel, section, calls } = setup({ confirm: () => false });
  section.querySelector('[data-backup]').click();
  section.querySelector('[data-apply]').click();
  await new Promise(setImmediate);
  assert.match(section.querySelector('[data-result]').textContent, /Cancelled/);
  panel.querySelector('[name=name]').value = 'New';
  panel.querySelector('form').dispatchEvent(new window.Event('input', { bubbles: true }));
  assert.equal(section.querySelector('[data-apply]').disabled, false);
  assert.equal(calls.length, 0);
});

test('rejects stale pages and invalid name lengths before any request', async () => {
  for (const change of ['stale', 'length']) {
    const { window, panel, section, calls } = setup();
    if (change === 'stale') window.document.querySelector('.quickedit-label').setAttribute('data-text', 'Changed');
    if (change === 'length') panel.querySelector('[name=name]').value = 'A'.repeat(33);
    section.querySelector('[data-apply]').click();
    await new Promise(setImmediate);
    assert.match(section.querySelector('[data-result]').textContent, change === 'stale' ? /village list changed/i : /exceeds/);
    assert.equal(section.querySelector('[data-apply]').disabled, false);
    assert.equal(calls.length, 0);
  }
});

test('stops after an uncertain request and shows remaining villages as pending', async () => {
  let calls = 0;
  const { section } = setup({ send: async (_url, options) => { calls += 1; if (calls === 2) throw new Error('Offline'); return { ok: true, json: async () => ({ response: { raw: options.body.get('text') } }) }; } });
  section.querySelector('[data-backup]').click();
  section.querySelector('[data-apply]').click();
  await new Promise(setImmediate);
  assert.equal(calls, 2);
  assert.match(section.querySelector('[data-result]').textContent, /unconfirmed result/);
  assert.match(section.querySelector('[data-results]').textContent, /Old 3 -> Foobar \[3\]: pending/);
  assert.equal(section.querySelector('[data-apply]').disabled, true);
});

test('stop waits for the current request and sends no further requests', async () => {
  let calls = 0;
  let finishRequest;
  const { section } = setup({ send: async (_url, options) => {
    calls += 1;
    await new Promise((resolve) => { finishRequest = resolve; });
    return { ok: true, json: async () => ({ response: { raw: options.body.get('text') } }) };
  } });
  section.querySelector('[data-backup]').click();
  section.querySelector('[data-apply]').click();
  await new Promise(setImmediate);
  assert.equal(section.querySelector('[data-stop]').disabled, false);
  section.querySelector('[data-stop]').click();
  finishRequest();
  await new Promise(setImmediate);
  assert.equal(calls, 1);
  assert.match(section.querySelector('[data-result]').textContent, /Stopped/);
  assert.match(section.querySelector('[data-results]').textContent, /Old 2 -> Foobar \[2\]: pending/);
});

test('preserves multiple backups and shows them after reopening', () => {
  const { window, panel, section } = setup();
  section.querySelector('[data-backup]').click();
  panel.querySelector('[name=name]').value = 'Another name';
  panel.querySelector('form').dispatchEvent(new window.Event('input', { bubbles: true }));
  section.querySelector('[data-backup]').click();
  assert.equal(window.localStorage.length, 2);
  panel.remove();
  const reopened = mountBulk(window.document, mountGamePreview(window.document), { confirm: () => false, getToken: () => '', send: () => {} });
  assert.equal(reopened.querySelectorAll('[data-backup-list] option').length, 2);
  assert.match(reopened.querySelector('[data-backup-list] option').textContent, /^\d{4}-\d{2}-\d{2}T/);
  assert.equal(reopened.querySelector('[data-backup-content], [data-export]'), null);
});

test('renaming does not require available local storage', async () => {
  const failedStorage = { length: 0, getItem: () => null, setItem: () => { throw new Error('Storage full'); } };
  const failed = setup({ getStorage: () => failedStorage });
  failed.section.querySelector('[data-backup]').click();
  assert.match(failed.section.querySelector('[data-result]').textContent, /Could not save/);
  assert.equal(failed.section.querySelector('[data-apply]').disabled, false);
  assert.equal(failed.calls.length, 0);
  failed.section.querySelector('[data-apply]').click();
  await new Promise(setImmediate);
  assert.equal(failed.calls.length, 3);
});

test('rechecks the page after confirmation before sending', async () => {
  let state;
  state = setup({ confirm: () => { state.window.document.querySelector('.quickedit-label').setAttribute('data-text', 'Changed'); return true; } });
  state.section.querySelector('[data-apply]').click();
  await new Promise(setImmediate);
  assert.match(state.section.querySelector('[data-result]').textContent, /village list changed/);
  assert.equal(state.calls.length, 0);
});

test('renames without creating a backup', async () => {
  const { window, section, calls } = setup();
  section.querySelector('[data-apply]').click();
  await new Promise(setImmediate);
  assert.equal(calls.length, 3);
  assert.equal(window.localStorage.length, 0);
});

test('can save current names even when naming settings are incomplete', () => {
  const { window, panel, section } = setup();
  panel.querySelector('[name=name]').value = '';
  section.querySelector('[data-backup]').click();
  const saved = JSON.parse(window.localStorage.getItem(section.querySelector('[data-backup-list]').value));
  assert.deepEqual(saved.villages.map((village) => village.name), ['Old 1', 'Old 2', 'Old 3']);
});

test('rejects invalid naming settings even without a backup', async () => {
  const { panel, section, calls } = setup();
  panel.querySelector('[name=name]').value = '';
  section.querySelector('[data-apply]').click();
  await new Promise(setImmediate);
  assert.match(section.querySelector('[data-result]').textContent, /Enter a village name/);
  assert.equal(calls.length, 0);
});

const savedVillages = [
  { id: '2', name: 'Original 2', proposedName: 'Old 2' },
  { id: '1', name: 'Original 1', proposedName: 'Old 1' },
  { id: '3', name: 'Original 3', proposedName: 'Old 3' },
];

test('previews and confirms restoration by ID without automatically saving names', async () => {
  const calls = [];
  let action;
  const { window, section } = setup({
    confirm: (_changes, context) => { action = context.action; return true; },
    send: async (url, options) => { calls.push({ id: new URL(url, window.location.origin).searchParams.get('village'), name: options.body.get('text') }); return { ok: true, json: async () => ({ response: { raw: options.body.get('text') } }) }; },
  }, savedVillages);
  section.querySelector('[data-preview-restore]').click();
  assert.equal(section.querySelector('[data-restore-preview]').hidden, false);
  assert.match(section.querySelector('[data-restore-preview] tbody').textContent, /Old 1 \[1\]Original 1/);
  assert.equal(calls.length, 0);
  section.querySelector('[data-restore]').click();
  await new Promise(setImmediate);
  assert.equal(action, 'restore');
  assert.deepEqual(calls, [{ id: '1', name: 'Original 1' }, { id: '2', name: 'Original 2' }, { id: '3', name: 'Original 3' }]);
  assert.equal(window.localStorage.length, 1);
  assert.match(section.querySelector('[data-result]').textContent, /Restore requests confirmed/);
});

test('rejects restore previews with missing villages or invalid name lengths', () => {
  for (const saved of [[...savedVillages, { id: '4', name: 'Missing' }], [{ id: '1', name: 'A'.repeat(33) }]]) {
    const { section, calls } = setup({}, saved);
    section.querySelector('[data-preview-restore]').click();
    assert.match(section.querySelector('[data-result]').textContent, /missing|exceeds/i);
    assert.equal(section.querySelector('[data-restore-preview]').hidden, true);
    assert.equal(calls.length, 0);
  }
});

test('cancelling a restore creates no new backup and sends no requests', async () => {
  const { window, section, calls } = setup({ confirm: () => false }, savedVillages);
  section.querySelector('[data-preview-restore]').click();
  section.querySelector('[data-restore]').click();
  await new Promise(setImmediate);
  assert.match(section.querySelector('[data-result]').textContent, /Restore cancelled/);
  assert.equal(window.localStorage.length, 1);
  assert.equal(calls.length, 0);
});

test('stops restoring on an uncertain response and leaves remaining villages pending', async () => {
  let calls = 0;
  const { window, section } = setup({ send: async (_url, options) => { calls += 1; if (calls === 2) throw new Error('Offline'); return { ok: true, json: async () => ({ response: { raw: options.body.get('text') } }) }; } }, savedVillages);
  section.querySelector('[data-preview-restore]').click();
  section.querySelector('[data-restore]').click();
  await new Promise(setImmediate);
  assert.equal(calls, 2);
  assert.equal(window.localStorage.length, 1);
  assert.match(section.querySelector('[data-results]').textContent, /Old 3 -> Original 3 \[3\]: pending/);
  assert.equal(section.querySelector('[data-restore]').disabled, true);
});

test('rejects a backup removed during restore confirmation', async () => {
  let state;
  state = setup({ confirm: () => { state.window.localStorage.clear(); return true; } }, savedVillages);
  state.section.querySelector('[data-preview-restore]').click();
  state.section.querySelector('[data-restore]').click();
  await new Promise(setImmediate);
  assert.match(state.section.querySelector('[data-result]').textContent, /backup is unavailable/);
  assert.equal(state.calls.length, 0);
});

test('changing the selected backup invalidates the restore preview', () => {
  const { window, section } = setup({}, savedVillages);
  section.querySelector('[data-preview-restore]').click();
  assert.equal(section.querySelector('[data-restore-preview]').hidden, false);
  section.querySelector('[data-backup-list]').dispatchEvent(new window.Event('change', { bubbles: true }));
  assert.equal(section.querySelector('[data-restore-preview]').hidden, true);
});