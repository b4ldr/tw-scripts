import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Window } from 'happy-dom';
import { mountFarmShaperMock } from '../../../test-site/farm-shaper-mock.mjs';

const fixtureHtml = await readFile(new URL('../../fixtures/farm-shaper/scout-report.html', import.meta.url), 'utf8');
const skeleton = '<nav id="mock-nav"></nav><ul id="mock-messages"></ul><div id="mock-page"></div>';

// Opens a mock page in a fresh window that shares the previous window's localStorage, like a page load.
// `tab` carries a tab's name and sessionStorage across its page loads.
function open(url, previous, tab = {}) {
  const window = new Window({ url });
  if (previous) for (const [key, value] of Object.entries({ ...previous.localStorage })) window.localStorage.setItem(key, value);
  for (const [key, value] of Object.entries(tab.session ?? {})) window.sessionStorage.setItem(key, value);
  if (tab.name) window.name = tab.name;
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

// A browser tab opened by the rally point dialog. follow() loads whatever page the tab navigated to.
function openTab(url, name, opener) {
  const tab = { name, closed: false, page: null };
  tab.load = (pageUrl, previous) => {
    const session = tab.page ? { ...tab.page.window.sessionStorage } : {};
    tab.page = open(pageUrl, previous, { name, session });
  };
  tab.follow = () => tab.load(tab.page.navigation.url, tab.page.window);
  // Enter submits the confirmation if one is showing, otherwise the rally point form.
  tab.enter = () => {
    const document = tab.page.window.document;
    const form = document.querySelector('select[name="building"]')?.form ?? document.getElementById('command-data-form');
    form.dispatchEvent(new tab.page.window.Event('submit', { cancelable: true }));
  };
  Object.defineProperty(tab, 'document', { get: () => tab.page.window.document });
  tab.load(url, opener);
  return tab;
}

const base = 'http://127.0.0.1:8000/test-site/farm-shaper-test.html';

test('walks through report, rally point tabs and confirmation without contacting the game', () => {
  const report = open(base);
  assert.equal(report.page.report.defender.id, '2002');
  assert.match(report.window.document.getElementById('mock-parsed').textContent, /"barracks": 3/);
  const panel = report.page.run();
  assert.equal(panel.querySelectorAll('[data-waves] tr').length, 13);
  panel.querySelector('[data-open]').click();
  assert.equal(report.navigation.url, `${base}?page=place&target=2002`);

  const rally = open(report.navigation.url, report.window);
  assert.equal(rally.window.document.querySelector('.target-input-field').value, '503|504');
  const tabs = [];
  rally.window.open = (url, name) => { const tab = openTab(url, name, rally.window); tabs[Number(name.split('_')[2])] = tab; return tab; };
  const dialog = rally.page.run();
  try {
    dialog.querySelector('[data-batch="0"]').click();
    assert.equal(tabs.length, 13);
    assert.match(tabs[0].document.body.textContent, /This tab holds one attack \(farmshaper_2002_0\)/);
    dialog.attackTabs.tick();
    assert.equal(tabs[0].document.getElementById('unit_input_ram').value, '7');
    assert.equal(tabs[0].document.getElementById('unit_input_catapult').value, '2');

    // Enter: the mock confirmation page loads in the tab and the target is selected for it.
    tabs[0].enter();
    assert.equal(tabs[0].page.navigation.url, `${base}?page=confirm`);
    tabs[0].follow();
    dialog.attackTabs.tick();
    assert.equal(tabs[0].document.querySelector('select[name="building"]').value, 'barracks');
    assert.equal(tabs[0].document.activeElement, tabs[0].document.getElementById('troop_confirm_submit'));

    // Enter again: sent, back on the rally point.
    tabs[0].enter();
    assert.equal(tabs[0].page.navigation.url, `${base}?page=place&target=2002`);
    tabs[0].follow();
    dialog.attackTabs.tick();
    assert.equal(dialog.querySelector('tr[data-wave="0"] [data-state]').textContent, 'Sent');
    assert.match(tabs[0].document.body.textContent, /503\|504: 7 Ram, 2 Cat → Barracks/);
    assert.equal(tabs[0].document.getElementById('units_entry_all_ram').textContent, '(43)');

    // A second tab sends too; the sent list keeps both even though its page loaded earlier.
    // (Browsers share localStorage between tabs; separate test windows need it copied.)
    tabs[1].enter();
    tabs[1].follow();
    dialog.attackTabs.tick();
    for (const [key, value] of Object.entries({ ...tabs[0].page.window.localStorage })) tabs[1].page.window.localStorage.setItem(key, value);
    tabs[1].enter();
    tabs[1].follow();
    assert.match(tabs[1].document.body.textContent, /7 Ram, 2 Cat → Barracks[\s\S]*2 Cat → Barracks/);
  } finally {
    dialog.attackTabs.stop();
  }
});

test('shows script errors as game messages and refuses a different target village', () => {
  const rally = open(`${base}?page=place&target=2002`);
  assert.equal(rally.page.run(), null);
  assert.match(rally.messages()[0][1], /Farm Shaper: No saved plan/);

  const report = open(base);
  report.page.run().querySelector('[data-open]').click();
  const place = open(report.navigation.url, report.window);
  place.window.document.getElementById('unit_input_catapult').value = '2';
  place.window.document.getElementById('command-data-form').dispatchEvent(new place.window.Event('submit', { cancelable: true }));
  const confirm = open(place.navigation.url, place.window, { name: 'farmshaper_2002_0', session: { ...place.window.sessionStorage } });
  const wrong = confirm.window.document.querySelector('.mock-wrong-target');
  wrong.checked = true;
  wrong.dispatchEvent(new confirm.window.Event('change'));
  confirm.page.run();
  assert.match(confirm.messages()[0][1], /not going to Barbarian village/);
  assert.equal(confirm.window.document.querySelector('select[name="building"]').value, 'main');
  wrong.checked = false;
  wrong.dispatchEvent(new confirm.window.Event('change'));
  confirm.page.run();
  assert.equal(confirm.window.document.querySelector('select[name="building"]').value, 'barracks');
});

test('handles a confirmation shown as a popup on the rally point, and labels each tab', () => {
  const report = open(base);
  report.page.run().querySelector('[data-open]').click();
  const rally = open(report.navigation.url, report.window);
  const popupSetting = rally.window.document.getElementById('mock-confirm-popup');
  popupSetting.checked = true;
  popupSetting.dispatchEvent(new rally.window.Event('change'));
  const tabs = [];
  rally.window.open = (url, name) => { const tab = openTab(url, name, rally.window); tabs[Number(name.split('_')[2])] = tab; return tab; };
  const dialog = rally.page.run();
  try {
    dialog.querySelector('[data-batch="0"]').click();
    dialog.attackTabs.tick();
    const tab = tabs[0];
    assert.equal(tab.document.title, '1/13 Barracks');
    const page = tab.document;
    tab.enter();
    assert.equal(tab.page.navigation.url, null, 'no new page: the confirmation is a popup');
    dialog.attackTabs.tick();
    assert.equal(tab.document, page);
    assert.equal(page.querySelector('#mock-confirm-popup-box select[name="building"]').value, 'barracks');
    assert.equal(dialog.querySelector('tr[data-wave="0"] [data-state]').textContent, 'Target set: press Enter to send');

    // Closing the popup without sending: nothing is refilled, and a new popup gets its target again.
    page.querySelector('#mock-confirm-popup-box .mock-back').click();
    dialog.attackTabs.tick();
    assert.match(dialog.querySelector('tr[data-wave="0"] [data-state]').textContent, /Confirmation closed/);
    tab.enter();
    dialog.attackTabs.tick();
    assert.equal(page.querySelector('#mock-confirm-popup-box select[name="building"]').value, 'barracks');

    tab.enter();
    tab.follow();
    dialog.attackTabs.tick();
    assert.equal(dialog.querySelector('tr[data-wave="0"] [data-state]').textContent, 'Sent');
    assert.match(tab.document.body.textContent, /7 Ram, 2 Cat → Barracks/);
  } finally {
    dialog.attackTabs.stop();
  }
});

test('running the script by hand in an attack tab fills that tab\'s own attack', () => {
  const report = open(base);
  report.page.run().querySelector('[data-open]').click();
  const tab = openTab(`${base}?page=place&target=2002`, 'farmshaper_2002_6', report.window);
  assert.equal(tab.page.page.run().message, 'Attack 7 (Headquarters) filled.');
  assert.equal(tab.document.getElementById('unit_input_catapult').value, '3');
  assert.equal(tab.document.title, '7/13 Headquarters');
  assert.equal(tab.document.getElementById('farm-shaper'), null, 'no dialog in an attack tab');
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
  rally.window.document.getElementById('command-data-form').dispatchEvent(new rally.window.Event('submit', { cancelable: true }));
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
