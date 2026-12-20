import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Window } from 'happy-dom';
import { PANEL_ID, mountDashboard } from '../../../src/scripts/incomings-dashboard/dashboard-ui.mjs';
import { addExampleNobleTrain, addExampleSizes } from '../../../test-site/incomings-examples.mjs';

const colouredRows = (document) => document.querySelectorAll('#incomings_table tr[data-incomings-category], #incomings_table tr[data-watchtower-size]').length;

const fixtureHtml = await readFile(new URL('../../fixtures/watchtower-highlight/incomings.html', import.meta.url), 'utf8');
const okSend = (requests = []) => async (url, options) => { requests.push({ url, body: options.body.toString() }); return { ok: true, json: async () => ({}) }; };
const yourNight = async () => ({ active: true, startHour: 22, endHour: 6, source: 'player' });

function setup({ previous = null, send = () => assert.fail('Unexpected request'), confirm = () => true, loadNightBonus = null, labels = {} } = {}) {
  const window = new Window({ url: 'https://en158.example/game.php?village=1814&screen=overview_villages&mode=incomings' });
  window.document.body.innerHTML = fixtureHtml;
  addExampleSizes(window.document);
  addExampleNobleTrain(window.document);
  const labelElements = window.document.querySelectorAll('.quickedit-label');
  for (const [index, text] of Object.entries(labels)) labelElements[index].textContent = text;
  window.confirm = confirm;
  const storage = previous ?? window.localStorage;
  const dashboard = mountDashboard({ window, storage, send, getToken: () => 'test-token', villageId: '1814', world: 'en158', loadNightBonus });
  const panel = window.document.getElementById(PANEL_ID);
  const click = (selector) => panel.querySelector(selector).click();
  const visibleAttacks = () => window.document.querySelectorAll('#incomings_table tr:not([data-incomings-hidden]) .quickedit').length;
  const choose = async (index, value) => {
    const menu = window.document.querySelectorAll('select.incomings-dashboard-tag')[index];
    menu.value = value;
    menu.dispatchEvent(new window.Event('change', { bubbles: true }));
    await new Promise((resolve) => setTimeout(resolve, 0));
  };
  const setView = (id, value) => {
    const select = panel.querySelector(`select[data-view="${id}"]`);
    select.value = value;
    select.dispatchEvent(new window.Event('change', { bubbles: true }));
  };
  return { window, document: window.document, dashboard, panel, click, storage, visibleAttacks, choose, setView };
}

const categoryRow = (panel, id) => panel.querySelector(`[data-categories] tr[data-category="${id}"]`);
const count = (panel, id) => categoryRow(panel, id).cells[3].textContent;

test('shows only what has been tagged: nothing until you tag an attack', () => {
  const { panel, document } = setup();
  assert.equal(panel.nextElementSibling, document.getElementById('incomings_form'));
  assert.equal(panel.querySelector('[data-summary]').textContent, '103 attacks on 11 villages on this page, 103 shown.');
  assert.deepEqual([...panel.querySelectorAll('[data-categories] tr[data-category]')].map((row) => [row.cells[1].textContent, row.cells[2].textContent, row.cells[3].textContent]), [
    ['Snipe', '[SNIPE]', '0'], ['Dodge', '[DODGE]', '0'], ['Needs support', '[SUPPORT]', '0'], ['Recap', '[RECAP]', '0'], ['Night bonus', 'automatic', '0'],
  ]);
  assert.equal(categoryRow(panel, 'night').querySelector('[data-action="edit"]'), null, 'the night bonus is not edited');
  assert.equal(colouredRows(document), 0, 'nothing tagged, nothing coloured, though the page has watchtower sizes');
  const menu = document.querySelector('#incomings_table select.incomings-dashboard-tag');
  assert.deepEqual([...menu.options].map((option) => option.textContent), ['Tag…', '[SNIPE] Snipe', '[DODGE] Dodge', '[SUPPORT] Needs support', '[RECAP] Recap']);
  assert.equal(menu.getAttribute('name'), null, 'never submitted with the game form');
  assert.equal(document.querySelectorAll('#incomings_table select.incomings-dashboard-tag').length, 103);
  assert.equal(panel.querySelector('[data-types]'), null);
  assert.equal(panel.querySelector('[data-words]'), null);
});

test('labels tagged earlier count on the next run', () => {
  const { panel, document } = setup({ labels: { 0: '[SNIPE] [DODGE] Ram', 1: '[dodge] Ram', 2: 'Ram [SNIPE]' } });
  assert.equal(count(panel, 'snipe'), '1');
  assert.equal(count(panel, 'dodge'), '2');
  const rows = document.querySelectorAll('#incomings_table tr[data-incomings-category]');
  assert.deepEqual([...rows].map((row) => row.getAttribute('data-incomings-category')), ['snipe', 'dodge'], 'the first category in the list gives the colour');
  assert.deepEqual([...document.querySelectorAll('select.incomings-dashboard-tag')[0].options].map((option) => option.textContent).slice(1, 3), ['Remove [SNIPE]', 'Remove [DODGE]']);
});

test('tags and untags an attack from its row menu, one request per choice', async () => {
  const requests = [];
  const { panel, choose, document } = setup({ send: okSend(requests) });
  const id = document.querySelectorAll('.quickedit[data-id]')[0].getAttribute('data-id');
  await choose(0, 'add:dodge');
  await choose(0, 'add:support');
  assert.equal(requests.length, 2);
  assert.equal(requests[0].url, `/game.php?village=1814&screen=info_command&ajaxaction=edit_other_comment&id=${id}`);
  assert.equal(new URLSearchParams(requests[1].body).get('text'), '[SUPPORT] [DODGE] Ram, Village 1 (564|421) , K45');
  assert.equal(new URLSearchParams(requests[1].body).get('h'), 'test-token');
  assert.equal(count(panel, 'dodge'), '1');
  assert.equal(count(panel, 'support'), '1');
  assert.equal(document.querySelector(`.quickedit[data-id="${id}"]`).closest('tr').getAttribute('data-incomings-category'), 'dodge', 'Dodge is above Needs support');
  await choose(0, 'remove:dodge');
  assert.equal(new URLSearchParams(requests.at(-1).body).get('text'), '[SUPPORT] Ram, Village 1 (564|421) , K45');
  assert.equal(panel.querySelector('[data-status]').textContent, 'Renamed to "[SUPPORT] Ram, Village 1 (564|421) , K45".');
  assert.equal(count(panel, 'dodge'), '0');
});

test('a refused rename is reported and the label is kept', async () => {
  const messages = [];
  const { panel, dashboard, document, window } = setup({ send: async () => ({ ok: true, json: async () => ({ error: 'Session expired' }) }) });
  window.UI = { ErrorMessage: (message) => messages.push(message) };
  await dashboard.tag(dashboard.state.last.attacks[10].id, 'add:snipe');
  assert.equal(panel.querySelector('[data-status]').textContent, 'The game refused the rename: Session expired');
  assert.ok(panel.querySelector('[data-status]').classList.contains('error'));
  assert.deepEqual(messages, ['The game refused the rename: Session expired']);
  assert.equal(document.querySelectorAll('.quickedit-label')[10].textContent, 'Noble 1/4');
});

test('a rename that would empty the label is refused', async () => {
  const { dashboard, panel } = setup({ labels: { 0: '[DODGE]' } });
  await dashboard.tag(dashboard.state.last.attacks[0].id, 'remove:dodge');
  assert.equal(panel.querySelector('[data-status]').textContent, 'The label would be empty, so the tag was kept.');
});

test('marks the attacks landing in your night bonus and counts them as a category', async () => {
  const { panel, dashboard, document, click, setView, visibleAttacks } = setup({ loadNightBonus: yourNight, labels: { 0: '[SNIPE] Ram' } });
  assert.equal(panel.querySelector('[data-night]').textContent, 'Night bonus: loading your settings…');
  assert.equal(count(panel, 'night'), '0');
  await dashboard.ready;
  assert.equal(panel.querySelector('[data-night]').textContent, 'Your night bonus: 22:00–06:00 server time, from your settings.');
  assert.equal(count(panel, 'night'), '15');
  const badges = [...document.querySelectorAll('#incomings_table .incomings-dashboard-night')];
  assert.equal(badges.length, 15);
  assert.ok(badges.every((badge) => /(22|23):\d\d:\d\d/.test(badge.parentElement.textContent)));
  assert.equal(badges[0].title, 'Lands during the night bonus (22:00–06:00, server time)');
  assert.equal(colouredRows(document), 1, 'only the tagged row is coloured, not the night bonus');
  assert.equal(document.querySelector('#incomings_table tr[data-incomings-category]').getAttribute('data-incomings-category'), 'snipe');
  assert.equal(categoryRow(panel, 'night').cells[0].textContent, 'night');
  assert.doesNotMatch(document.getElementById('incomings-dashboard-rows-style').textContent, /"night"/);
  click('[data-action="sort"]');
  assert.equal(document.querySelectorAll('#incomings_table .incomings-dashboard-night').length, 15, 'kept when sorted, not doubled');
  setView('night', 'hide');
  assert.equal(visibleAttacks(), 103 - 15);
  setView('night', 'show');
  assert.equal(visibleAttacks(), 15);
  setView('snipe', 'show');
  assert.equal(visibleAttacks(), 16, 'show only: rows in any category set to it');
});

test('uses the world night bonus, and says when there is none or it cannot be loaded', async () => {
  const world = setup({ loadNightBonus: async () => ({ active: true, startHour: 0, endHour: 8, source: 'world' }) });
  await world.dashboard.ready;
  assert.equal(world.panel.querySelector('[data-night]').textContent, 'Night bonus: 00:00–08:00 server time, from the world settings.');
  const none = setup({ loadNightBonus: async () => ({ active: false, source: 'world' }) });
  await none.dashboard.ready;
  assert.equal(none.panel.querySelector('[data-night]').textContent, 'Night bonus: none on this world.');
  const failed = setup({ loadNightBonus: async () => { throw new Error('Settings page request failed (500).'); } });
  await failed.dashboard.ready;
  assert.equal(failed.panel.querySelector('[data-night]').textContent, 'Night bonus: your settings could not be loaded (Settings page request failed (500).).');
  assert.equal(count(failed.panel, 'night'), '0');
});

test('search narrows the rows; show choices and the sort are saved per world', () => {
  const first = setup({ labels: { 0: '[SNIPE] Ram' } });
  first.setView('snipe', 'show');
  assert.equal(first.visibleAttacks(), 1);
  first.setView('snipe', 'hide');
  assert.equal(first.visibleAttacks(), 102);
  const search = first.panel.querySelector('[data-search]');
  search.value = 'Village 29 (';
  search.dispatchEvent(new first.window.Event('input', { bubbles: true }));
  assert.ok(first.visibleAttacks() >= 1 && first.visibleAttacks() < 10);
  first.click('[data-action="sort"]');
  assert.equal(first.panel.querySelector('[data-action="sort"]').textContent, 'Game order');
  assert.equal(first.document.querySelectorAll('tr.incomings-dashboard-village').length, 11);

  const second = setup({ previous: first.storage, labels: { 0: '[SNIPE] Ram' } });
  // happy-dom's select.value misreads a `selected` option written as HTML, so read the option itself.
  assert.equal(second.panel.querySelector('select[data-view="snipe"] option[selected]').value, 'hide');
  assert.equal(second.visibleAttacks(), 102, 'the search is not saved');
  assert.equal(second.document.querySelectorAll('tr.incomings-dashboard-village').length, 11);
  second.click('[data-action="sort"]');
  assert.equal(second.document.querySelectorAll('tr.incomings-dashboard-village').length, 0);
});

test('adds, edits, moves and deletes categories, which only have a name, colour and tag', () => {
  const { panel, click, window, dashboard } = setup({ labels: { 3: '[WATCH] Ram' } });
  click('[data-action="add"]');
  const form = panel.querySelector('[data-editor]');
  assert.deepEqual([...form.querySelectorAll('input')].map((input) => input.name), ['name', 'color', 'tag']);
  form.querySelector('[name="name"]').value = 'Watch';
  form.querySelector('[name="color"]').value = '#00ff00';
  form.querySelector('[name="tag"]').value = 'WATCH';
  form.dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true }));
  const added = dashboard.state.settings.categories.at(-1);
  assert.deepEqual([added.name, added.color, added.tag], ['Watch', '#00ff00', 'WATCH']);
  assert.equal(count(panel, added.id), '1', 'already tagged attacks count straight away');
  assert.equal(panel.querySelector('[data-status]').textContent, 'Saved Watch.');

  click(`[data-action="up"][data-id="${added.id}"]`);
  assert.equal(dashboard.state.settings.categories.at(-2).id, added.id);

  click('[data-action="edit"][data-id="snipe"]');
  const edit = panel.querySelector('[data-editor]');
  edit.querySelector('[name="name"]').value = 'Snipe now';
  edit.dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true }));
  assert.equal(categoryRow(panel, 'snipe').cells[1].textContent, 'Snipe now');

  click('[data-action="edit"][data-id="snipe"]');
  click('[data-editor] [data-action="delete"]');
  assert.equal(categoryRow(panel, 'snipe'), null);
  click('[data-action="defaults"]');
  assert.ok(categoryRow(panel, 'snipe'));
  assert.equal(dashboard.state.settings.categories.length, 4);
});

test('cancel and refused confirmations change nothing', () => {
  const { panel, click, dashboard } = setup({ confirm: () => false });
  click('[data-action="edit"][data-id="dodge"]');
  click('[data-editor] [data-action="delete"]');
  assert.ok(categoryRow(panel, 'dodge'));
  click('[data-editor] [data-action="cancel"]');
  assert.equal(panel.querySelector('[data-editor]'), null);
  click('[data-action="defaults"]');
  assert.equal(dashboard.state.settings.categories.length, 4);
});

test('running it twice keeps one panel and sends one request per menu change', async () => {
  const requests = [];
  const { window, document, choose } = setup({ send: okSend(requests) });
  mountDashboard({ window, storage: window.localStorage, send: okSend(requests), getToken: () => 't', villageId: '1814', world: 'en158' });
  assert.equal(document.querySelectorAll(`#${PANEL_ID}`).length, 1);
  assert.equal(document.querySelectorAll('#incomings-dashboard-style').length, 1);
  await choose(0, 'add:snipe');
  assert.equal(requests.length, 1);
});

test('explains when the table is missing or empty', () => {
  const window = new Window({ url: 'https://en158.example/game.php' });
  assert.throws(() => mountDashboard({ window, storage: window.localStorage, send: () => {}, getToken: () => 't', villageId: '1', world: 'w' }), /incoming commands table was not found/);
  window.document.body.innerHTML = '<form id="incomings_form"><table id="incomings_table"><tr><th>Command (0)</th></tr></table></form>';
  mountDashboard({ window, storage: window.localStorage, send: () => {}, getToken: () => 't', villageId: '1', world: 'w' });
  assert.equal(window.document.querySelector('[data-summary]').textContent, 'No incoming attacks on this page.');
});
