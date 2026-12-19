import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Window } from 'happy-dom';
import { mountFarmShaperMock } from '../../../test-site/farm-shaper-mock.mjs';

const fixtureHtml = await readFile(new URL('../../fixtures/farm-shaper/scout-report.html', import.meta.url), 'utf8');
const skeleton = '<nav id="mock-nav"></nav><ul id="mock-messages"></ul><div id="mock-page"></div>';

// Opens a mock page in a fresh window that shares the previous window's localStorage, like a page load.
function open(url, previous) {
  const window = new Window({ url });
  if (previous) for (const [key, value] of Object.entries({ ...previous.localStorage })) window.localStorage.setItem(key, value);
  window.document.body.innerHTML = skeleton;
  window.fetch = () => { throw new Error('Unexpected network request'); };
  const navigation = { url: null };
  window.location.assign = (target) => { navigation.url = target; };
  window.location.reload = () => { navigation.url = window.location.href; };
  window.confirm = () => true;
  const page = mountFarmShaperMock(window, { fixtureHtml });
  const messages = () => [...window.document.querySelectorAll('.mock-message')].map((item) => [item.classList.contains('mock-success') ? 'success' : 'error', item.textContent]);
  return { window, page, navigation, messages };
}

const base = 'http://127.0.0.1:8000/test-site/farm-shaper-test.html';

test('walks through report, rally point and confirmation without contacting the game', () => {
  const report = open(base);
  assert.equal(report.page.report.defender.id, '2002');
  assert.match(report.window.document.getElementById('mock-parsed').textContent, /"barracks": 3/);
  const panel = report.page.run();
  assert.equal(panel.querySelectorAll('[data-waves] tr').length, 13);
  panel.querySelector('[data-open]').click();
  assert.equal(report.navigation.url, `${base}?page=place&target=2002`);

  const rally = open(report.navigation.url, report.window);
  assert.equal(rally.window.document.querySelector('.target-input-field').value, '503|504');
  rally.page.run().querySelector('[data-fill="0"]').click();
  assert.deepEqual(rally.messages(), [['success', 'Attack 1 (Barracks) filled.']]);
  assert.equal(rally.window.document.getElementById('unit_input_ram').value, '7');
  rally.window.document.getElementById('mock-attack').click();
  assert.equal(rally.navigation.url, `${base}?page=confirm`);

  const confirm = open(rally.navigation.url, rally.window);
  const select = confirm.window.document.querySelector('select[name="building"]');
  assert.equal(select.value, 'main');
  confirm.page.run();
  assert.equal(select.value, 'barracks');
  assert.match(confirm.messages()[0][1], /Catapult target set to Barracks/);
  confirm.window.document.getElementById('mock-send').click();
  assert.equal(confirm.navigation.url, `${base}?page=place&target=2002`);

  const next = open(confirm.navigation.url, confirm.window);
  assert.match(next.window.document.body.textContent, /503\|504: 7 Ram, 2 Cat → Barracks/);
  assert.equal(next.window.document.getElementById('units_entry_all_ram').textContent, '(43)');
  assert.match(next.page.run().querySelector('tr.farm-shaper-next').textContent, /Barracks/);
  assert.equal(next.window.document.querySelectorAll('tr.farm-shaper-done').length, 1);
});

test('shows script errors as game messages and refuses a different target village', () => {
  const rally = open(`${base}?page=place&target=2002`);
  assert.equal(rally.page.run(), null);
  assert.match(rally.messages()[0][1], /Farm Shaper: No saved plan/);

  const report = open(base);
  report.page.run().querySelector('[data-open]').click();
  const place = open(report.navigation.url, report.window);
  place.page.run().querySelector('[data-fill="0"]').click();
  place.window.document.getElementById('mock-attack').click();
  const confirm = open(place.navigation.url, place.window);
  const wrong = confirm.window.document.getElementById('mock-wrong-target');
  wrong.checked = true;
  wrong.dispatchEvent(new confirm.window.Event('change'));
  confirm.page.run();
  assert.match(confirm.messages()[0][1], /not going to Barbarian village/);
  assert.equal(confirm.window.document.querySelector('select[name="building"]').value, 'main');
});

test('uses a pasted report, rejects attacks without troops and resets everything', () => {
  const report = open(base);
  report.window.document.getElementById('mock-report-html').value = fixtureHtml.replace('"level":"3"},{"id":"smith"', '"level":"9"},{"id":"smith"');
  report.window.document.getElementById('mock-use-report').click();
  const pasted = open(report.navigation.url, report.window);
  assert.equal(pasted.page.report.buildings.barracks, 9);
  assert.match(pasted.window.document.body.textContent, /Showing your pasted report/);

  const rally = open(`${base}?page=place&target=2002`, pasted.window);
  rally.window.document.getElementById('unit_input_catapult').value = '999';
  rally.window.document.getElementById('mock-attack').click();
  assert.deepEqual(rally.messages(), [['error', 'Not enough units: catapult.']]);
  assert.equal(rally.navigation.url, null);

  rally.window.document.getElementById('mock-reset').click();
  assert.equal(Object.keys({ ...rally.window.localStorage }).filter((key) => key.startsWith('farm-shaper')).length, 0);
});

test('refuses to run anywhere but localhost', () => {
  const window = new Window({ url: 'https://en1.tribalwars.net/game.php' });
  window.document.body.innerHTML = skeleton;
  assert.throws(() => mountFarmShaperMock(window, { fixtureHtml }), /only on localhost/);
});

test('also runs on the published GitHub Pages site', () => {
  const window = new Window({ url: 'https://b4ldr.github.io/tw-scripts/test-site/farm-shaper-test.html' });
  window.document.body.innerHTML = skeleton;
  window.fetch = () => { throw new Error('Unexpected network request'); };
  assert.equal(mountFarmShaperMock(window, { fixtureHtml }).report.defender.id, '2002');
});
