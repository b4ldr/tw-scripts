import test from 'node:test';
import assert from 'node:assert/strict';
import { Window } from 'happy-dom';
import { mountGamePreview } from '../../../src/scripts/village-renamer/game-preview.mjs';
import { mountBulk } from '../../../src/scripts/village-renamer/bulk-ui.mjs';
import { createBackupStore } from '../../../src/scripts/village-renamer/backup-store.mjs';

function setup(overrides = {}, savedVillages = null, villageNames = ['Old 1', 'Old 2', 'Old 3']) {
  const window = new Window({ url: 'https://example.test/game.php?screen=overview_villages' });
  window.document.body.innerHTML = villageNames.map((name, index) => `<span class="quickedit-vn" data-id="${index + 1}" data-length="32"><span class="quickedit-label" data-text="${name}">${name} (430|414) K44</span></span>`).join('');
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

test('reports backup success and bulk validation errors through Tribal Wars UI messages', async () => {
  const { window, section } = setup();
  const messages = [];
  window.UI = {
    SuccessMessage(message) { messages.push(['success', message]); },
    ErrorMessage(message) { messages.push(['error', message]); },
  };
  section.querySelector('[data-backup]').click();
  window.document.querySelector('.quickedit-label').setAttribute('data-text', 'Changed');
  section.querySelector('[data-apply]').click();
  await new Promise(setImmediate);
  assert.equal(messages[0][0], 'success');
  assert.match(messages[0][1], /saved locally/i);
  assert.equal(messages[1][0], 'error');
  assert.match(messages[1][1], /village list changed/i);
});

test('spaces request starts by 200 ms without adding delay after a slow response', async () => {
  let clock = 0;
  const starts = [];
  const { panel, section } = setup({
    now: () => clock,
    wait: async (delay) => { clock += delay; },
    send: async (_url, options) => {
      starts.push(clock);
      clock += options.body.get('text') === '0001 Foobar' ? 350 : 50;
      return { ok: true, json: async () => ({ response: { raw: options.body.get('text') } }) };
    },
  });
  panel.querySelector('form').dispatchEvent(new panel.ownerDocument.defaultView.Event('input', { bubbles: true }));
  section.querySelector('[data-apply]').click();
  await new Promise(setImmediate);
  assert.deepEqual(starts, [0, 350, 550]);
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
  assert.match(section.querySelector('[data-results]').textContent, /Old 3 -> 0003 Foobar \[3\]: pending/);
  assert.equal(section.querySelector('[data-apply]').disabled, true);
});

test('stop waits for the current request and sends no further requests', async () => {
  let calls = 0;
  let finishRequest;
  const { window, panel, section } = setup({ send: async (_url, options) => {
    calls += 1;
    await new Promise((resolve) => { finishRequest = resolve; });
    return { ok: true, json: async () => ({ response: { raw: options.body.get('text') } }) };
  } });
  section.querySelector('[data-backup]').click();
  section.querySelector('[data-apply]').click();
  await new Promise(setImmediate);
  assert.equal(section.querySelector('[data-stop]').disabled, false);
  assert.equal(panel.querySelector('[data-close]').disabled, true);
  assert.equal(panel.dispatchEvent(new window.Event('cancel', { cancelable: true })), false);
  assert.equal(panel.open, true);
  section.querySelector('[data-stop]').click();
  finishRequest();
  await new Promise(setImmediate);
  assert.equal(calls, 1);
  assert.match(section.querySelector('[data-result]').textContent, /Stopped/);
  assert.match(section.querySelector('[data-results]').textContent, /Old 2 -> 0002 Foobar \[2\]: pending/);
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

test('saves a named backup and deletes it only after confirmation', () => {
  const { window, section } = setup();
  const name = section.querySelector('[data-backup-name]');
  const remove = section.querySelector('[data-delete-backup]');
  name.value = ' Before war ';
  section.querySelector('[data-backup]').click();
  assert.equal(name.value, '');
  assert.match(section.querySelector('[data-backup-list] option').textContent, /^Before war — /);
  assert.equal(remove.disabled, false);

  let prompt;
  window.confirm = (message) => { prompt = message; return false; };
  remove.click();
  assert.match(prompt, /Before war/);
  assert.equal(window.localStorage.length, 1);

  window.confirm = () => true;
  remove.click();
  assert.equal(window.localStorage.length, 0);
  assert.equal(section.querySelector('[data-backup-list] option').textContent, 'No saved backups');
  assert.equal(remove.disabled, true);
  assert.match(section.querySelector('[data-result]').textContent, /Before war.*deleted/);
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

test('skips villages that already have the requested same name', async () => {
  let count;
  const { window, panel, section, calls } = setup({ confirm: (changes) => { count = changes.length; return true; } }, null, ['Foobar', 'Old 2', 'Foobar']);
  const form = panel.querySelector('form');
  form.elements.numbered.checked = false;
  form.dispatchEvent(new window.Event('input', { bubbles: true }));
  assert.deepEqual([...panel.querySelectorAll('.renamer-table tbody tr')].map((row) => row.hidden), [true, false, true]);
  form.elements.showSkipped.checked = true;
  form.dispatchEvent(new window.Event('input', { bubbles: true }));
  assert.deepEqual([...panel.querySelectorAll('.renamer-table tbody tr')].map((row) => row.hidden), [false, false, false]);
  section.querySelector('[data-apply]').click();
  await new Promise(setImmediate);
  assert.equal(count, 1);
  assert.deepEqual(calls.map((url) => new URL(url, 'https://example.test').searchParams.get('village')), ['2']);
});

test('number prefixes are on by default and preserve matching numbered villages', async () => {
  const requests = [];
  const { panel, section } = setup({ send: async (url, options) => {
    requests.push({ id: new URL(url, 'https://example.test').searchParams.get('village'), name: options.body.get('text') });
    return { ok: true, json: async () => ({ response: { raw: options.body.get('text') } }) };
  } }, null, ['0005 Foobar', 'Old 2', '0001 Foobar']);
  section.querySelector('[data-apply]').click();
  await new Promise(setImmediate);
  assert.deepEqual(requests, [{ id: '2', name: '0002 Foobar' }]);
});

test('does not reuse unique names already held by other villages', async () => {
  const requests = [];
  const { panel, section } = setup({ send: async (url, options) => {
    requests.push({ id: new URL(url, 'https://example.test').searchParams.get('village'), name: options.body.get('text') });
    return { ok: true, json: async () => ({ response: { raw: options.body.get('text') } }) };
  } }, null, ['Ash', 'Old 2', 'Elm']);
  panel.querySelector('[name=mode]').value = 'unique';
  panel.querySelector('[name=names]').value = 'Oak\nAsh\nElm';
  panel.querySelector('[name=numbered]').checked = false;
  section.querySelector('[data-apply]').click();
  await new Promise(setImmediate);
  assert.deepEqual(requests, [{ id: '2', name: 'Oak' }]);
});

test('unique names use number prefixes by default in bulk requests', async () => {
  const requests = [];
  const { panel, section } = setup({ send: async (_url, options) => {
    requests.push(options.body.get('text'));
    return { ok: true, json: async () => ({ response: { raw: options.body.get('text') } }) };
  } });
  panel.querySelector('[name=mode]').value = 'unique';
  panel.querySelector('[name=names]').value = 'Oak\nAsh\nElm';
  section.querySelector('[data-apply]').click();
  await new Promise(setImmediate);
  assert.deepEqual(requests, ['0001 Oak', '0002 Ash', '0003 Elm']);
});

test('applies one new name while preserving numbered villages and leaving the rest waiting', async () => {
  const requests = [];
  let confirmed = 0;
  const { window, panel, section } = setup({
    confirm: (changes) => { confirmed = changes.length; return true; },
    send: async (url, options) => {
      requests.push({ id: new URL(url, 'https://example.test').searchParams.get('village'), name: options.body.get('text') });
      return { ok: true, json: async () => ({ response: { raw: options.body.get('text') } }) };
    },
  }, null, ['0000 Jorvik', 'New village', '0002 Rome', 'Another new village']);
  const form = panel.querySelector('form');
  form.elements.mode.value = 'unique';
  form.elements.names.value = 'Athens';
  form.dispatchEvent(new window.Event('input', { bubbles: true }));
  assert.deepEqual([...panel.querySelectorAll('.renamer-table tbody tr td:nth-child(3)')].map((cell) => cell.textContent), ['Skip', 'Rename', 'Skip', 'Waiting for name']);
  section.querySelector('[data-apply]').click();
  await new Promise(setImmediate);
  assert.equal(confirmed, 1);
  assert.deepEqual(requests, [{ id: '2', name: '0001 Athens' }]);
  assert.match(section.querySelector('[data-result]').textContent, /1 village is waiting for a name/);
});

test('does not send requests when all supplied names are already used', async () => {
  let confirmations = 0;
  const { panel, section, calls } = setup({ confirm: () => { confirmations += 1; return true; } }, null, ['0001 Rome', 'New village']);
  panel.querySelector('[name=mode]').value = 'unique';
  panel.querySelector('[name=names]').value = 'Rome';
  section.querySelector('[data-apply]').click();
  await new Promise(setImmediate);
  assert.equal(confirmations, 0);
  assert.equal(calls.length, 0);
  assert.match(section.querySelector('[data-result]').textContent, /No available names/);
});

test('force requires enough names to rename every village', async () => {
  let confirmations = 0;
  const { panel, section, calls } = setup({ confirm: () => { confirmations += 1; return true; } });
  panel.querySelector('[name=mode]').value = 'unique';
  panel.querySelector('[name=names]').value = 'Athens';
  panel.querySelector('[name=force]').checked = true;
  section.querySelector('[data-apply]').click();
  await new Promise(setImmediate);
  assert.equal(confirmations, 0);
  assert.equal(calls.length, 0);
  assert.match(section.querySelector('[data-result]').textContent, /Force requires/);
});

test('force confirms and sends every village, even when names already match', async () => {
  let confirmation;
  const { panel, section, calls } = setup({ confirm: (changes, context) => { confirmation = { count: changes.length, force: context.force }; return true; } }, null, ['Foobar', 'Foobar', 'Foobar']);
  panel.querySelector('[name=force]').checked = true;
  section.querySelector('[data-apply]').click();
  await new Promise(setImmediate);
  assert.deepEqual(confirmation, { count: 3, force: true });
  assert.deepEqual(calls.map((url) => new URL(url, 'https://example.test').searchParams.get('village')), ['1', '2', '3']);
});

test('rejects a force setting changed during confirmation', async () => {
  let state;
  state = setup({ confirm: () => { state.panel.querySelector('[name=force]').checked = true; return true; } });
  state.section.querySelector('[data-apply]').click();
  await new Promise(setImmediate);
  assert.match(state.section.querySelector('[data-result]').textContent, /preview changed/i);
  assert.equal(state.calls.length, 0);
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

test('force rename does not force unchanged backup restores', async () => {
  const { panel, section, calls } = setup({}, [{ id: '1', name: 'Old 1' }, { id: '2', name: 'Original 2' }]);
  panel.querySelector('[name=force]').checked = true;
  section.querySelector('[data-preview-restore]').click();
  section.querySelector('[data-restore]').click();
  await new Promise(setImmediate);
  assert.deepEqual(calls.map((url) => new URL(url, 'https://example.test').searchParams.get('village')), ['2']);
});
