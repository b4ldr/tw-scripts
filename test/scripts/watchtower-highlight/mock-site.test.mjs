import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Window } from 'happy-dom';
import { mountWatchtowerHighlightMock } from '../../../test-site/watchtower-highlight-mock.mjs';

const fixture = await readFile(new URL('../../fixtures/watchtower-highlight/incomings.html', import.meta.url), 'utf8');
const base = 'http://127.0.0.1:8000/test-site/watchtower-highlight-test.html';

function open(previous = null, url = base) {
  const window = new Window({ url });
  if (previous) for (const [key, value] of Object.entries({ ...previous.localStorage })) window.localStorage.setItem(key, value);
  window.document.body.innerHTML = '<ul id="mock-messages"></ul><div id="mock-page"></div>';
  window.fetch = () => assert.fail('Unexpected network request');
  let reloaded = false;
  window.location.reload = () => { reloaded = true; };
  window.confirm = () => true;
  const page = mountWatchtowerHighlightMock(window, { fixture });
  return { window, page, reloaded: () => reloaded };
}

test('shows the saved page with example sizes and colours it without contacting the game', () => {
  const { window, page } = open();
  assert.equal(page.examples, true);
  assert.equal(window.game_data.mode, 'incomings');
  const { counts, nobles } = page.run();
  assert.deepEqual(counts, { small: 4, medium: 3, large: 3, pending: 93, unknown: 0 });
  assert.equal(nobles, 1);
});

test('the example option can be turned off', () => {
  const first = open();
  const box = first.window.document.getElementById('mock-examples');
  box.checked = false;
  box.dispatchEvent(new first.window.Event('change'));
  assert.equal(first.reloaded(), true);
  const second = open(first.window);
  assert.equal(second.page.examples, false);
  assert.deepEqual(second.page.run().counts, { small: 4, medium: 0, large: 0, pending: 99, unknown: 0 });
});

test('uses a pasted table, then goes back to the saved one', () => {
  const first = open();
  first.window.document.getElementById('mock-table-html').value = '<form id="incomings_form"><table id="incomings_table"><tr><th>Command</th></tr><tr><td><span class="quickedit" data-id="1"><span class="icon-container"><img src="https://x/graphic/command/attack_large.webp"></span></span></td></tr></table></form>';
  first.window.document.getElementById('mock-use-table').click();
  const second = open(first.window);
  assert.equal(second.page.examples, false, 'examples only change the saved page');
  assert.equal(second.window.document.getElementById('mock-examples').disabled, true);
  assert.deepEqual(second.page.run().counts, { small: 0, medium: 0, large: 1, pending: 0, unknown: 0 });
  second.window.document.getElementById('mock-sample-table').click();
  assert.equal(open(second.window).page.run().attacks, 103);
});

test('reports an empty paste and a missing table through the mock UI', () => {
  const { window, page } = open();
  window.document.getElementById('mock-use-table').click();
  assert.equal(window.document.querySelector('.mock-error').textContent, 'Paste the table HTML first.');
  window.document.getElementById('incomings_table').remove();
  assert.equal(page.run(), null);
  assert.match(window.document.querySelector('.mock-error').textContent, /^Watchtower Highlight: The incoming commands table was not found/);
});

test('reset clears the mock state', () => {
  const first = open();
  first.window.localStorage.setItem('watchtower-highlight-mock:v1', '{"examples":false}');
  first.window.document.getElementById('mock-reset').click();
  assert.equal(first.window.localStorage.getItem('watchtower-highlight-mock:v1'), null);
});

test('refuses to run off test hosts', () => {
  const window = new Window({ url: 'https://en158.tribalwars.net/game.php?screen=overview_villages&mode=incomings' });
  window.document.body.innerHTML = '<ul id="mock-messages"></ul><div id="mock-page"></div>';
  assert.throws(() => mountWatchtowerHighlightMock(window, { fixture }), /only on localhost/);
});
