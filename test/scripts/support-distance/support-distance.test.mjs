import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Window } from 'happy-dom';
import { readSupportRows } from '../../../src/scripts/support-distance/support-rows.mjs';
import { DEFAULT_RED_DISTANCE, createSettingsStore, defaultSettings, normalizeSettings } from '../../../src/scripts/support-distance/settings.mjs';
import { PANEL_ID, applyColours, mountSupportPanel } from '../../../src/scripts/support-distance/support-ui.mjs';
import { colourSupportPage, detectSupportPage, runSupportDistance } from '../../../src/scripts/support-distance/support-distance.mjs';

const fixtureHtml = await readFile(new URL('../../fixtures/support-distance/units-home.html', import.meta.url), 'utf8');
// The fixture was saved in 0398 Masada (352|473).
const ORIGIN = { id: '22456', name: '0398 Masada', x: 352, y: 473, coord: '352|473' };

function page(url = 'https://en158.example/game.php?village=22456&screen=place&mode=units') {
  const window = new Window({ url });
  window.document.body.innerHTML = fixtureHtml;
  window.game_data = { world: 'en158', screen: 'place', mode: 'units', village: { ...ORIGIN, id: 22456 } };
  window.fetch = () => assert.fail('Unexpected request');
  return window;
}

const bandOf = (row) => Number(row.getAttribute('data-support-distance-band'));
const colourOf = (row) => row.getAttribute('data-support-distance-color');

test('reads every supporting village and skips the home and total rows', () => {
  const window = page();
  const rows = readSupportRows(window.document, ORIGIN);
  assert.equal(rows.length, 25);
  assert.deepEqual(rows.find((entry) => entry.village.id === '23153').village, { id: '23153', playerId: '1000001', label: '0399 Alamut (Player) (351|474) K43', x: 351, y: 474, coord: '351|474' });
  assert.ok(Math.abs(rows.find((entry) => entry.village.id === '23153').distance - Math.SQRT2) < 1e-9);
});

test('distances from coordinates match the game\'s distance column', () => {
  const rows = readSupportRows(page().document, ORIGIN);
  for (const { village, distance, distanceCell } of rows) {
    assert.ok(Math.abs(distance - Number(distanceCell.textContent)) <= 0.05, `${village.label}: ${distance} vs ${distanceCell.textContent}`);
  }
});

test('falls back to the distance column without the current village', () => {
  const rows = readSupportRows(page().document);
  assert.equal(rows.length, 25);
  assert.equal(rows.find((entry) => entry.village.id === '24826').distance, 14.3);
});

test('explains when the Defenses table is missing', () => {
  const window = new Window();
  assert.throws(() => readSupportRows(window.document, ORIGIN), /Defenses table was not found/);
});

test('fixed mode derives bands from the red distance, counts them, and recolours cleanly', () => {
  const window = page();
  const rows = readSupportRows(window.document, ORIGIN);
  assert.deepEqual(applyColours(window.document, rows, { mode: 'fixed', redDistance: DEFAULT_RED_DISTANCE }).counts, [2, 1, 0, 8, 6, 8]);
  const alamut = rows.find((entry) => entry.village.id === '23153');
  assert.equal(bandOf(alamut.row), 0);
  assert.equal(colourOf(alamut.row), 'hsl(120, 65%, 78%)');
  assert.equal(alamut.row.style.getPropertyValue('--support-distance-color'), 'hsl(120, 65%, 78%)');
  assert.equal(colourOf(rows.find((entry) => entry.distance > 100).row), 'hsl(0, 65%, 78%)');
  assert.equal(alamut.distanceCell.title, '1.4 fields (Up to 20 fields)');
  assert.equal(colourOf(rows.find((entry) => entry.village.id === '24826').row), 'hsl(120, 65%, 78%)', 'both villages under 20 fields are green');
  assert.match(window.document.getElementById('support-distance-style').textContent, /tr\[data-support-distance-color\] > td \{ background-color: var\(--support-distance-color\) !important/);

  const result = applyColours(window.document, rows, { mode: 'fixed', redDistance: 50 });
  assert.deepEqual(result.limits, [10, 20, 30, 40, 50]);
  assert.deepEqual(result.counts, [1, 1, 0, 1, 0, 22]);
  assert.equal(bandOf(rows.find((entry) => entry.village.id === '24826').row), 1);
  assert.equal(window.document.querySelectorAll('#support-distance-style').length, 1);
});

test('relative mode makes the closest village green and the furthest red', () => {
  const window = page();
  const rows = readSupportRows(window.document, ORIGIN);
  const result = applyColours(window.document, rows, { mode: 'relative', redDistance: DEFAULT_RED_DISTANCE });
  assert.equal(result.min.toFixed(1), '1.4');
  assert.equal(result.max.toFixed(1), '155.7');
  const closest = rows.find((entry) => entry.distance === result.min);
  const furthest = rows.find((entry) => entry.distance === result.max);
  assert.equal(colourOf(closest.row), 'hsl(120, 65%, 78%)');
  assert.equal(colourOf(furthest.row), 'hsl(0, 65%, 78%)');
  assert.equal(furthest.distanceCell.title, '155.7 fields (100% of the way from closest to furthest)');
  // Helms Deep (14.3 fields) is 8% of the way from 1.4 to 155.7.
  assert.equal(colourOf(rows.find((entry) => entry.village.id === '24826').row), 'hsl(110, 65%, 78%)');
  assert.ok(rows.every((entry) => !entry.row.hasAttribute('data-support-distance-band')), 'relative mode has no bands');
});

test('relative mode copes with one village or none', () => {
  const window = page();
  const rows = readSupportRows(window.document, ORIGIN).slice(0, 1);
  assert.deepEqual({ ...applyColours(window.document, rows, { mode: 'relative', redDistance: 100 }) }, { mode: 'relative', min: rows[0].distance, max: rows[0].distance });
  assert.equal(colourOf(rows[0].row), 'hsl(120, 65%, 78%)');
  assert.deepEqual(applyColours(window.document, [], { mode: 'relative', redDistance: 100 }), { mode: 'relative', min: 0, max: 0 });
});

test('settings are saved per world and fall back to the defaults', () => {
  const window = new Window();
  const store = createSettingsStore(window.localStorage, 'en158');
  assert.deepEqual(store.load(), { mode: 'relative', redDistance: 100 });
  store.save({ mode: 'fixed', redDistance: 72.5 });
  assert.deepEqual(store.load(), { mode: 'fixed', redDistance: 72.5 });
  assert.deepEqual(createSettingsStore(window.localStorage, 'en159').load(), defaultSettings());
  assert.throws(() => store.save({ mode: 'fixed', redDistance: 0.5 }), /Invalid red distance/);
  assert.throws(() => store.save({ mode: 'fixed', redDistance: '50' }), /Invalid red distance/);
  assert.throws(() => store.save({ mode: 'nearest', redDistance: 50 }), /Invalid colour mode/);
  window.localStorage.setItem('support-distance:v1:en158:settings', '{"mode":"nearest","redDistance":0}');
  assert.deepEqual(store.load(), defaultSettings());
  assert.deepEqual(normalizeSettings({ mode: 'fixed', redDistance: 'x' }), { mode: 'fixed', redDistance: DEFAULT_RED_DISTANCE });
  assert.deepEqual(normalizeSettings(null), defaultSettings());
});

test('the panel shows the legend, switches mode and saves a new red distance', () => {
  const window = page();
  const messages = [];
  window.UI = { SuccessMessage: (message) => messages.push(message), ErrorMessage: () => assert.fail('Unexpected error message') };
  const store = createSettingsStore(window.localStorage, 'en158');
  const panel = colourSupportPage(window.document, { page: 'place', origin: ORIGIN, store });
  const form = window.document.getElementById('units_home').closest('form');
  assert.equal(panel.nextElementSibling, form, 'panel sits before the game form, not inside it');
  assert.equal(panel.querySelector('p').textContent, 'Support distance from (352|473): 25 supporting villages.');
  const legend = () => [...panel.querySelectorAll('[data-legend] li')].map((item) => item.textContent);
  const radio = (mode) => panel.querySelector(`input[name=mode][value=${mode}]`);
  assert.equal(radio('relative').checked, true, 'relative is the default');
  assert.deepEqual(panel.querySelector('fieldset').textContent.trim().replace(/\s+/g, ' '), 'Colours Relative to this village Fixed distance');
  assert.deepEqual(legend(), ['Closest: 1.4 fields', '', 'Furthest: 155.7 fields']);
  assert.equal(panel.querySelector('[data-fixed]').hidden, true);

  radio('fixed').checked = true;
  radio('fixed').dispatchEvent(new window.Event('change'));
  assert.equal(panel.querySelector('[data-fixed]').hidden, false);
  assert.deepEqual(legend(), ['Up to 20 fields: 2', '20–40 fields: 1', '40–60 fields: 0', '60–80 fields: 8', '80–100 fields: 6', 'Over 100 fields: 8']);
  assert.equal(panel.querySelector('[data-select-green]').closest('[data-fixed]'), panel.querySelector('[data-fixed]'), 'Select green is shown in Fixed mode only');
  panel.querySelector('[data-select-green]').click();
  const ticked = [...form.querySelectorAll('#units_home input[type=checkbox]')].filter((box) => box.checked);
  assert.equal(ticked.length, 2, 'ticks the two green rows for Send back');
  assert.ok(ticked.every((box) => box.closest('tr').getAttribute('data-support-distance-band') === '0'));
  assert.equal(panel.querySelector('[data-status]').textContent, '2 green rows selected.');

  const input = panel.querySelector('input[name=redDistance]');
  assert.equal(input.value, '100');
  const submit = () => panel.querySelector('[data-settings]').dispatchEvent(new window.Event('submit', { cancelable: true }));
  input.value = '80';
  submit();
  assert.deepEqual(legend(), ['Up to 16 fields: 2', '16–32 fields: 0', '32–48 fields: 1', '48–64 fields: 0', '64–80 fields: 8', 'Over 80 fields: 14']);
  assert.deepEqual(store.load(), { mode: 'fixed', redDistance: 80 });
  assert.equal(panel.querySelector('[data-status]').textContent, 'Saved.');
  assert.deepEqual(messages, ['Support distance: red distance saved.']);

  input.value = '0';
  submit();
  assert.equal(panel.querySelector('[data-status]').textContent, 'Enter a distance of at least 1.');
  assert.deepEqual(store.load().redDistance, 80);

  radio('relative').checked = true;
  radio('relative').dispatchEvent(new window.Event('change'));
  assert.deepEqual(legend(), ['Closest: 1.4 fields', '', 'Furthest: 155.7 fields']);
  assert.equal(panel.querySelector('[data-fixed]').hidden, true);
  assert.deepEqual(store.load(), { mode: 'relative', redDistance: 80 }, 'mode is saved and the red distance is kept');

  radio('fixed').checked = true;
  radio('fixed').dispatchEvent(new window.Event('change'));
  assert.equal(panel.querySelector('[data-fixed]').hidden, false);
  assert.deepEqual(legend(), ['Up to 16 fields: 2', '16–32 fields: 0', '32–48 fields: 1', '48–64 fields: 0', '64–80 fields: 8', 'Over 80 fields: 14']);
  panel.querySelector('[data-reset]').click();
  assert.equal(input.value, '100');
  assert.deepEqual(store.load(), { mode: 'fixed', redDistance: 100 });
  assert.equal(legend().length, 6);
});

test('the panel still colours the rows when settings cannot be saved', () => {
  const window = page();
  window.UI = { SuccessMessage: () => assert.fail('Nothing was saved'), ErrorMessage: () => {} };
  const store = { load: () => ({ mode: 'fixed', redDistance: DEFAULT_RED_DISTANCE }), save: () => { throw new Error('Could not save the settings in local storage.'); } };
  const panel = colourSupportPage(window.document, { page: 'place', store });
  panel.querySelector('input[name=redDistance]').value = '50';
  panel.querySelector('[data-settings]').dispatchEvent(new window.Event('submit', { cancelable: true }));
  assert.equal(panel.querySelector('[data-status]').textContent, 'Could not save the settings in local storage.');
  assert.equal(panel.querySelector('[data-legend] li').textContent, 'Up to 10 fields: 1');
});

test('the legend says when there is no support', () => {
  const window = page();
  const panel = mountSupportPanel(window.document, { table: window.document.getElementById('units_home'), rows: [], summary: ': 0 supporting villages.', store: createSettingsStore(window.localStorage, 'en158') });
  assert.match(panel.textContent, /0 supporting villages/);
  assert.deepEqual([...panel.querySelectorAll('[data-legend] li')].map((item) => item.textContent), ['No supporting villages.']);
});

test('running it twice replaces the panel instead of adding another', () => {
  const window = page();
  runSupportDistance(window);
  const panel = runSupportDistance(window);
  assert.equal(window.document.querySelectorAll(`#${PANEL_ID}`).length, 1);
  assert.equal(panel.querySelectorAll('[data-legend] li').length, 3);
});

test('runs on the Troops tab with saved settings and opens the support overview from other pages', () => {
  const window = page();
  window.localStorage.setItem('support-distance:v1:en158:settings', '{"mode":"relative","redDistance":50}');
  const panel = runSupportDistance(window);
  assert.equal(panel.querySelector('input[name=redDistance]').value, '50');
  assert.equal(panel.querySelector('input[name=mode][value=relative]').checked, true);
  assert.match(panel.querySelector('[data-legend]').textContent, /Furthest: 155\.7 fields/);

  const elsewhere = page('https://en158.example/game.php?village=22456&screen=place');
  let destination = null;
  elsewhere.location.assign = (url) => { destination = url; };
  assert.equal(runSupportDistance(elsewhere), null);
  assert.equal(destination, 'https://en158.example/game.php?village=22456&mode=units&type=away_detail&filter_villages=1&screen=overview_villages');
  assert.equal(elsewhere.document.getElementById(PANEL_ID), null);

  // Another tab of the troops overview also goes to the Support tab, keeping the sitter context.
  const otherTab = page('https://en158.example/game.php?village=22456&t=99&screen=overview_villages&mode=units&type=complete');
  otherTab.location.assign = (url) => { destination = url; };
  assert.equal(runSupportDistance(otherTab), null);
  assert.equal(destination, 'https://en158.example/game.php?village=22456&t=99&mode=units&type=away_detail&filter_villages=1&screen=overview_villages');
});
