import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Window } from 'happy-dom';
import { parseReport, parseSpyBuildings } from '../../src/shared/report.mjs';

const fixture = await readFile(new URL('../fixtures/farm-shaper/scout-report.html', import.meta.url), 'utf8');

function reportPage(html = fixture) {
  const window = new Window({ url: 'https://world.example/game.php?village=1001&screen=report&mode=all&view=777' });
  window.document.body.innerHTML = html;
  return window.document;
}

test('parses villages, report ID, defending units and scouted buildings', () => {
  const report = parseReport(reportPage());
  assert.equal(report.id, '777');
  assert.deepEqual(report.attacker, { id: '1001', name: 'Home', x: 500, y: 500, coord: '500|500', player: { id: '99', name: 'Me' } });
  assert.deepEqual(report.defender, { id: '2002', name: 'Barbarian village', x: 503, y: 504, coord: '503|504', player: null });
  assert.deepEqual(report.defenderUnits, { spear: 0, axe: 0 });
  assert.deepEqual(report.buildings, { main: 5, barracks: 3, smith: 2, place: 1, wood: 12, stone: 11, iron: 10, farm: 4, storage: 8, hide: 2, wall: 3 });
});

test('falls back to the building tables when the hidden JSON is missing or broken', () => {
  const withoutJson = reportPage(fixture.replace(/<input type="hidden" id="attack_spy_building_data"[^>]*>/, ''));
  const fromTables = parseSpyBuildings(withoutJson);
  assert.deepEqual(fromTables, parseReport(reportPage()).buildings);
  const broken = reportPage(fixture.replace(/value='[^']*'/, "value='not json'"));
  assert.deepEqual(parseSpyBuildings(broken), fromTables);
});

test('returns null for buildings when nothing was scouted', () => {
  const document = reportPage('<table id="attack_info_def"></table>');
  const report = parseReport(document);
  assert.equal(report.buildings, null);
  assert.equal(report.defender.id, null);
});
