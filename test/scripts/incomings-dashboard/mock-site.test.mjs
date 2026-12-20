import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Window } from 'happy-dom';
import { createMockTransport, mountIncomingsDashboardMock } from '../../../test-site/incomings-dashboard-mock.mjs';

const fixture = await readFile(new URL('../../fixtures/watchtower-highlight/incomings.html', import.meta.url), 'utf8');
const base = 'http://127.0.0.1:8000/test-site/incomings-dashboard-test.html';

function open(previous = null) {
  const window = new Window({ url: base });
  if (previous) for (const [key, value] of Object.entries({ ...previous.localStorage })) window.localStorage.setItem(key, value);
  window.document.body.innerHTML = '<ul id="mock-messages"></ul><div id="mock-page"></div>';
  window.fetch = () => assert.fail('Unexpected network request');
  let reloaded = false;
  window.location.reload = () => { reloaded = true; };
  window.confirm = () => true;
  const transport = createMockTransport({ delayMs: 0 });
  const page = mountIncomingsDashboardMock(window, { fixture, transport });
  return { window, page, transport, reloaded: () => reloaded };
}

test('shows the saved page with example attacks and runs the dashboard without contacting the game', async () => {
  const { window, page, transport } = open();
  assert.equal(page.examples, true);
  const dashboard = page.run();
  assert.equal(dashboard.state.last.counts.snipe, 2, 'two examples are tagged [SNIPE]');
  assert.equal(window.document.querySelectorAll('#incomings_table tr[data-incomings-category]').length, 4, 'only the tagged examples are coloured');
  assert.equal(window.document.querySelectorAll('#incomings_table tr[data-watchtower-size]').length, 0);
  await dashboard.ready;
  assert.equal(window.document.querySelector('#incomings-dashboard [data-summary]').textContent.replace(/\s+/g, ' ').trim(), '103 attacks · [SNIPE] 2 · [DODGE] 1 · [SUPPORT] 1 · night bonus 15 (22:00–06:00)');
  assert.equal(dashboard.state.last.counts.night, 15);
  await dashboard.tag(dashboard.state.last.attacks[0].id, 'add:snipe');
  assert.equal(transport.requests.length, 1);
  assert.match(transport.requests[0].url, /village=1814&screen=info_command&ajaxaction=edit_other_comment/);
  assert.match(window.document.getElementById('mock-requests').textContent, /^1 request sent, last: text=%5BSNIPE%5D/);
  assert.doesNotMatch(window.document.getElementById('mock-requests').textContent, /mock-token/);
});

test('the example option can be turned off', () => {
  const first = open();
  const box = first.window.document.getElementById('mock-examples');
  box.checked = false;
  box.dispatchEvent(new first.window.Event('change'));
  assert.equal(first.reloaded(), true);
  const second = open(first.window);
  assert.equal(second.page.examples, false);
  assert.equal(second.page.run().state.last.counts.snipe, 0, 'no example tags');
});

test('uses a pasted table, then goes back to the saved one', () => {
  const first = open();
  first.window.document.getElementById('mock-table-html').value = '<form id="incomings_form"><table id="incomings_table"><tr><th>Command</th></tr><tr><td><span class="quickedit" data-id="1"><span class="icon-container"><img src="https://x/graphic/command/attack_large.webp"></span><span class="quickedit-label">Attack</span></span></td></tr></table></form>';
  first.window.document.getElementById('mock-use-table').click();
  const second = open(first.window);
  assert.equal(second.page.examples, false);
  assert.equal(second.page.run().state.last.attacks.length, 1);
  second.window.document.getElementById('mock-sample-table').click();
  assert.equal(open(second.window).page.run().state.last.attacks.length, 103);
});

test('reports an empty paste and a missing table through the mock UI', () => {
  const { window, page } = open();
  window.document.getElementById('mock-use-table').click();
  assert.equal(window.document.querySelector('.mock-error').textContent, 'Paste the table HTML first.');
  window.document.getElementById('incomings_table').remove();
  assert.equal(page.run(), null);
  assert.match(window.document.querySelector('.mock-error').textContent, /^Incomings Dashboard: The incoming commands table was not found/);
});

test('reset clears the mock state and the dashboard settings of the mock world', () => {
  const first = open();
  first.page.run();
  first.window.document.querySelector('#incomings-dashboard [data-action="sort"]').click();
  first.window.localStorage.setItem('incomings-dashboard:v1:other-world', '{}');
  assert.ok(first.window.localStorage.getItem('incomings-dashboard:v1:mock-world'));
  first.window.document.getElementById('mock-reset').click();
  assert.equal(first.window.localStorage.getItem('incomings-dashboard-mock:v1'), null);
  assert.equal(first.window.localStorage.getItem('incomings-dashboard:v1:mock-world'), null);
  assert.ok(first.window.localStorage.getItem('incomings-dashboard:v1:other-world'));
});

test('refuses to run off test hosts', () => {
  const window = new Window({ url: 'https://en158.tribalwars.net/game.php?screen=overview_villages&mode=incomings' });
  window.document.body.innerHTML = '<ul id="mock-messages"></ul><div id="mock-page"></div>';
  assert.throws(() => mountIncomingsDashboardMock(window, { fixture }), /only on localhost/);
});
