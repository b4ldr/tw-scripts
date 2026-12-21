import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Window } from 'happy-dom';
import { readOverviewSupportRows } from '../../../src/scripts/support-distance/support-rows.mjs';
import { createSettingsStore } from '../../../src/scripts/support-distance/settings.mjs';
import { colourSupportPage, detectSupportPage, runSupportDistance } from '../../../src/scripts/support-distance/support-distance.mjs';

const fixtureHtml = await readFile(new URL('../../fixtures/support-distance/support-overview.html', import.meta.url), 'utf8');
const OVERVIEW_URL = 'https://en158.example/game.php?village=23153&screen=overview_villages&mode=units&type=away_detail&filter_villages=1';

function page(url = OVERVIEW_URL) {
  const window = new Window({ url });
  window.document.body.innerHTML = fixtureHtml;
  window.game_data = { world: 'en158', screen: 'overview_villages', mode: 'units', village: { id: 23153, name: '0399 Alamut', x: 351, y: 474, coord: '351|474' } };
  window.fetch = () => assert.fail('Unexpected request');
  window.location.assign = (target) => assert.fail(`Unexpected navigation to ${target}`);
  return window;
}

test('reads each support with the village it was sent from, skipping header and footer rows', () => {
  const rows = readOverviewSupportRows(page().document);
  assert.equal(rows.length, 60);
  assert.equal(new Set(rows.map((entry) => entry.origin.coord)).size, 7);
  const gimle = rows.find((entry) => entry.village.id === '11027');
  assert.equal(gimle.origin.coord, '432|412');
  assert.equal(gimle.origin.label, '0000 Jorvik (432|412) K44');
  assert.equal(gimle.distance, 2);
  assert.ok(rows.every((entry) => entry.row.classList.contains('row_a') || entry.row.classList.contains('row_b')));
});

test('distances from coordinates match the game\'s rounded distance column', () => {
  for (const { village, origin, distance, distanceCell } of readOverviewSupportRows(page().document)) {
    assert.ok(Math.abs(distance - Number(distanceCell.textContent)) <= 0.5, `${origin.coord} → ${village.coord}: ${distance} vs ${distanceCell.textContent}`);
  }
});

test('falls back to the distance column when a group\'s village has no coordinates', () => {
  const window = page();
  const header = window.document.querySelector('#units_table tr.units_away .quickedit-label');
  header.textContent = 'Renamed village';
  const firstGroup = readOverviewSupportRows(window.document).filter((entry) => entry.origin === null);
  assert.equal(firstGroup.length, 8);
  assert.equal(firstGroup.find((entry) => entry.village.id === '11027').distance, 2);
});

test('explains when the support table is missing', () => {
  assert.throws(() => readOverviewSupportRows(new Window().document), /Overviews, Troops, Support/);
});

test('recognises both pages from the URL', () => {
  assert.equal(detectSupportPage(new URL(OVERVIEW_URL)), 'overview');
  assert.equal(detectSupportPage(new URL('https://en158.example/game.php?screen=place&mode=units')), 'place');
  assert.equal(detectSupportPage(new URL('https://en158.example/game.php?screen=overview_villages&mode=units&type=support_detail')), null);
  assert.equal(detectSupportPage(new URL('https://en158.example/game.php?screen=place')), null);
});

test('colours the overview and puts the panel outside the Withdraw form', () => {
  const window = page();
  const panel = colourSupportPage(window.document, { page: 'overview', store: createSettingsStore(window.localStorage, 'en158') });
  assert.equal(panel.nextElementSibling, window.document.getElementById('overview_form'));
  assert.equal(panel.querySelector('p').textContent, 'Support distance: 60 supports sent from 7 of your villages on this page.');
  assert.equal(window.document.querySelectorAll('#units_table tr[data-support-distance-color]').length, 60);
  assert.equal(window.document.querySelectorAll('#units_table tr.units_away[data-support-distance-color]').length, 0, 'group headers stay uncoloured');
  const closest = window.document.querySelector('#units_table tr[data-support-distance-color="hsl(120, 65%, 78%)"]');
  assert.ok(closest, 'the closest support is green');
  assert.match(panel.querySelector('[data-legend]').textContent, /Closest: 1\.4 fields.*Furthest: 111\.0 fields/);
});

test('runs on the support overview without going to the rally point', () => {
  const window = page();
  window.localStorage.setItem('support-distance:v1:en158:settings', '{"mode":"fixed","redDistance":50}');
  const panel = runSupportDistance(window);
  assert.deepEqual([...panel.querySelectorAll('[data-legend] li')].map((item) => item.textContent.replace(/: \d+$/, '')), ['Up to 10 fields', '10–20 fields', '20–30 fields', '30–40 fields', '40–50 fields', 'Over 50 fields']);
});

test('Select green ticks only the green supports, ready for Withdraw', () => {
  const window = page();
  const store = createSettingsStore(window.localStorage, 'en158');
  store.save({ mode: 'fixed', redDistance: 100 });
  const form = window.document.getElementById('overview_form');
  form.addEventListener('submit', () => assert.fail('Nothing is submitted'));
  const panel = colourSupportPage(window.document, { page: 'overview', store });
  const boxes = () => [...window.document.querySelectorAll('#units_table input.village_checkbox')];
  boxes().at(-1).checked = true;
  panel.querySelector('[data-select-green]').click();
  const ticked = boxes().filter((box) => box.checked);
  const green = window.document.querySelectorAll('#units_table tr[data-support-distance-band="0"]');
  assert.ok(green.length > 0);
  assert.equal(ticked.length, green.length);
  assert.ok(ticked.every((box) => box.closest('tr').getAttribute('data-support-distance-band') === '0'));
  assert.equal(panel.querySelector('[data-status]').textContent, `${green.length} green rows selected.`);
  assert.equal(window.document.getElementById('all').checked, false, 'the game\'s select all box is left alone');
});
