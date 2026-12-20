import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Window } from 'happy-dom';
import { readSupportRows } from '../../../src/scripts/support-distance/support-rows.mjs';
import { DEFAULT_LIMITS, createSettingsStore, defaultSettings, normalizeSettings } from '../../../src/scripts/support-distance/settings.mjs';
import { PANEL_ID, applyColours, mountSupportPanel } from '../../../src/scripts/support-distance/support-ui.mjs';
import { runSupportDistance } from '../../../src/scripts/support-distance/support-distance.mjs';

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

test('fixed mode colours rows by band, counts them, and recolours cleanly', () => {
  const window = page();
  const rows = readSupportRows(window.document, ORIGIN);
  assert.deepEqual(applyColours(window.document, rows, { mode: 'fixed', limits: DEFAULT_LIMITS }).counts, [1, 1, 1, 0, 14, 8]);
  const alamut = rows.find((entry) => entry.village.id === '23153');
  assert.equal(bandOf(alamut.row), 0);
  assert.equal(colourOf(alamut.row), 'hsl(120, 65%, 78%)');
  assert.equal(alamut.row.style.getPropertyValue('--support-distance-color'), 'hsl(120, 65%, 78%)');
  assert.equal(colourOf(rows.find((entry) => entry.distance > 100).row), 'hsl(0, 65%, 78%)');
  assert.equal(alamut.distanceCell.title, '1.4 fields (Up to 10 fields)');
  assert.match(window.document.getElementById('support-distance-style').textContent, /#units_home tr\[data-support-distance-color\] > td \{ background-color: var\(--support-distance-color\) !important/);

  assert.deepEqual(applyColours(window.document, rows, { mode: 'fixed', limits: [50] }).counts, [3, 22]);
  assert.equal(bandOf(rows.find((entry) => entry.village.id === '24826').row), 0);
  assert.equal(window.document.querySelectorAll('#support-distance-style').length, 1);
});

test('relative mode makes the closest village green and the furthest red', () => {
  const window = page();
  const rows = readSupportRows(window.document, ORIGIN);
  const result = applyColours(window.document, rows, { mode: 'relative', limits: DEFAULT_LIMITS });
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
  assert.deepEqual({ ...applyColours(window.document, rows, { mode: 'relative', limits: [] }) }, { mode: 'relative', min: rows[0].distance, max: rows[0].distance });
  assert.equal(colourOf(rows[0].row), 'hsl(120, 65%, 78%)');
  assert.deepEqual(applyColours(window.document, [], { mode: 'relative', limits: [] }), { mode: 'relative', min: 0, max: 0 });
});

test('settings are saved per world and fall back to the defaults', () => {
  const window = new Window();
  const store = createSettingsStore(window.localStorage, 'en158');
  assert.deepEqual(store.load(), { mode: 'relative', limits: DEFAULT_LIMITS });
  store.save({ mode: 'relative', limits: [5, 50] });
  assert.deepEqual(store.load(), { mode: 'relative', limits: [5, 50] });
  assert.deepEqual(createSettingsStore(window.localStorage, 'en159').load(), defaultSettings());
  assert.throws(() => store.save({ mode: 'fixed', limits: [50, 5] }), /Invalid band limits/);
  assert.throws(() => store.save({ mode: 'nearest', limits: [5] }), /Invalid colour mode/);
  window.localStorage.setItem('support-distance:v1:en158:settings', '{"mode":"nearest","limits":[0]}');
  assert.deepEqual(store.load(), defaultSettings());
  assert.deepEqual(normalizeSettings({ mode: 'relative', limits: 'x' }), { mode: 'relative', limits: DEFAULT_LIMITS });
  assert.deepEqual(normalizeSettings(null), defaultSettings());
});

test('the panel shows the legend, switches mode and saves new limits', () => {
  const window = page();
  const messages = [];
  window.UI = { SuccessMessage: (message) => messages.push(message), ErrorMessage: () => assert.fail('Unexpected error message') };
  const store = createSettingsStore(window.localStorage, 'en158');
  const panel = mountSupportPanel(window.document, { rows: readSupportRows(window.document, ORIGIN), origin: ORIGIN, store });
  const form = window.document.getElementById('units_home').closest('form');
  assert.equal(panel.nextElementSibling, form, 'panel sits before the game form, not inside it');
  assert.match(panel.textContent, /from \(352\|473\): 25 supporting villages/);
  const legend = () => [...panel.querySelectorAll('[data-legend] li')].map((item) => item.textContent);
  const radio = (mode) => panel.querySelector(`input[name=mode][value=${mode}]`);
  assert.equal(radio('relative').checked, true, 'relative is the default');
  assert.deepEqual(panel.querySelector('fieldset').textContent.trim().replace(/\s+/g, ' '), 'Colours Relative to this village Fixed limits');
  assert.deepEqual(legend(), ['Closest: 1.4 fields', '', 'Furthest: 155.7 fields']);
  assert.equal(panel.querySelector('[data-fixed]').hidden, true);

  radio('fixed').checked = true;
  radio('fixed').dispatchEvent(new window.Event('change'));
  assert.equal(panel.querySelector('[data-fixed]').hidden, false);
  assert.deepEqual(legend(), ['Up to 10 fields: 1', '10–20 fields: 1', '20–40 fields: 1', '40–70 fields: 0', '70–100 fields: 14', 'Over 100 fields: 8']);

  const input = panel.querySelector('input[name=limits]');
  assert.equal(input.value, '10, 20, 40, 70, 100');
  const submit = () => panel.querySelector('[data-settings]').dispatchEvent(new window.Event('submit', { cancelable: true }));
  input.value = '80';
  submit();
  assert.deepEqual(legend(), ['Up to 80 fields: 11', 'Over 80 fields: 14']);
  assert.deepEqual(store.load(), { mode: 'fixed', limits: [80] });
  assert.equal(panel.querySelector('[data-status]').textContent, 'Saved.');
  assert.deepEqual(messages, ['Support distance: limits saved.']);

  input.value = '80, 40';
  submit();
  assert.equal(panel.querySelector('[data-status]').textContent, 'Limits must go up from left to right.');
  assert.deepEqual(store.load().limits, [80]);

  radio('relative').checked = true;
  radio('relative').dispatchEvent(new window.Event('change'));
  assert.deepEqual(legend(), ['Closest: 1.4 fields', '', 'Furthest: 155.7 fields']);
  assert.equal(panel.querySelector('[data-fixed]').hidden, true);
  assert.deepEqual(store.load(), { mode: 'relative', limits: [80] }, 'mode is saved and the limits are kept');

  radio('fixed').checked = true;
  radio('fixed').dispatchEvent(new window.Event('change'));
  assert.equal(panel.querySelector('[data-fixed]').hidden, false);
  assert.deepEqual(legend(), ['Up to 80 fields: 11', 'Over 80 fields: 14']);
  panel.querySelector('[data-reset]').click();
  assert.equal(input.value, '10, 20, 40, 70, 100');
  assert.deepEqual(store.load(), { mode: 'fixed', limits: DEFAULT_LIMITS });
  assert.equal(legend().length, 6);
});

test('the panel still colours the rows when settings cannot be saved', () => {
  const window = page();
  window.UI = { SuccessMessage: () => assert.fail('Nothing was saved'), ErrorMessage: () => {} };
  const store = { load: () => ({ mode: 'fixed', limits: DEFAULT_LIMITS }), save: () => { throw new Error('Could not save the settings in local storage.'); } };
  const panel = mountSupportPanel(window.document, { rows: readSupportRows(window.document, ORIGIN), store });
  panel.querySelector('input[name=limits]').value = '50';
  panel.querySelector('[data-settings]').dispatchEvent(new window.Event('submit', { cancelable: true }));
  assert.equal(panel.querySelector('[data-status]').textContent, 'Could not save the settings in local storage.');
  assert.equal(panel.querySelectorAll('[data-legend] li').length, 2);
});

test('the legend says when there is no support', () => {
  const window = page();
  const panel = mountSupportPanel(window.document, { rows: [], store: createSettingsStore(window.localStorage, 'en158') });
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

test('runs on the Troops tab with saved limits and goes there from other pages', () => {
  const window = page();
  window.localStorage.setItem('support-distance:v1:en158:settings', '{"mode":"relative","limits":[50]}');
  const panel = runSupportDistance(window);
  assert.equal(panel.querySelector('input[name=limits]').value, '50');
  assert.equal(panel.querySelector('input[name=mode][value=relative]').checked, true);
  assert.match(panel.querySelector('[data-legend]').textContent, /Furthest: 155\.7 fields/);

  const elsewhere = page('https://en158.example/game.php?village=22456&screen=place');
  let destination = null;
  elsewhere.location.assign = (url) => { destination = url; };
  assert.equal(runSupportDistance(elsewhere), null);
  assert.equal(destination, 'https://en158.example/game.php?village=22456&mode=units&screen=place');
  assert.equal(elsewhere.document.getElementById(PANEL_ID), null);
});
