import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Window } from 'happy-dom';
import { mountSupportDistanceMock } from '../../../test-site/support-distance-mock.mjs';

const fixtureHtml = await readFile(new URL('../../fixtures/support-distance/units-home.html', import.meta.url), 'utf8');
const base = 'http://127.0.0.1:8000/test-site/support-distance-test.html';

function open(url = base, previous = null) {
  const window = new Window({ url });
  if (previous) for (const [key, value] of Object.entries({ ...previous.localStorage })) window.localStorage.setItem(key, value);
  window.document.body.innerHTML = '<ul id="mock-messages"></ul><div id="mock-page"></div>';
  window.fetch = () => assert.fail('Unexpected network request');
  let reloaded = false;
  window.location.reload = () => { reloaded = true; };
  window.confirm = () => true;
  const page = mountSupportDistanceMock(window, { fixtureHtml });
  return { window, page, reloaded: () => reloaded };
}

test('colours the saved table without contacting the game', () => {
  const { window, page } = open();
  assert.equal(window.game_data.village.coord, '352|473');
  const panel = page.run();
  assert.match(panel.querySelector('[data-legend]').textContent, /Closest: 1\.4 fields.*Furthest: 155\.7 fields/);
  assert.equal(window.document.querySelectorAll('#units_home tr[data-support-distance-color]').length, 25);
});

test('uses a pasted table with its own village coordinates', () => {
  const first = open();
  const { document } = first.window;
  document.getElementById('mock-table-html').value = '<form><table id="units_home"><tr><th></th><th></th><th></th></tr><tr><td></td><td><span class="village_anchor" data-id="1"><a>A (503|504) K55</a></span></td><td>5</td></tr></table></form>';
  document.getElementById('mock-coord').value = '500|500';
  document.getElementById('mock-use-table').click();
  assert.equal(first.reloaded(), true);

  const second = open(base, first.window);
  assert.equal(second.window.game_data.village.coord, '500|500');
  const panel = second.page.run();
  assert.match(panel.textContent, /from \(500\|500\): 1 supporting village\./);
  assert.equal(second.window.document.querySelector('#units_home tr[data-support-distance-color]').getAttribute('data-support-distance-color'), 'hsl(120, 65%, 78%)');
});

test('reports a missing table and coordinates through the mock UI', () => {
  const { window, page } = open();
  window.document.getElementById('mock-coord').value = 'nowhere';
  window.document.getElementById('mock-table-html').value = '<p>x</p>';
  window.document.getElementById('mock-use-table').click();
  assert.match(window.document.querySelector('.mock-error').textContent, /coordinates/);
  window.document.getElementById('units_home').remove();
  assert.equal(page.run(), null);
  assert.equal(window.document.querySelector('.mock-error').textContent, 'Support Distance: The Defenses table was not found. Open the rally point Troops tab.');
});

test('refuses to run off test hosts', () => {
  const window = new Window({ url: 'https://en158.tribalwars.net/game.php?screen=place' });
  window.document.body.innerHTML = '<ul id="mock-messages"></ul><div id="mock-page"></div>';
  assert.throws(() => mountSupportDistanceMock(window, { fixtureHtml }), /only on localhost/);
});
