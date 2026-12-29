import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Window } from 'happy-dom';
import { parseRamDamage, parseReport, parseReportBuffs, parseSpyBuildings, parseUnitLosses, parseUnitTable } from '../../src/shared/report.mjs';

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
  assert.equal(report.morale, null);
});

const liveFixture = await readFile(new URL('../fixtures/shared/scout-report.html', import.meta.url), 'utf8');

test('reads the defending troops, their losses and the wall from a scout report saved in a live game', () => {
  const report = parseReport(reportPage(liveFixture));
  assert.deepEqual(report.defender, { id: '2001', name: 'Enemy village', x: 505, y: 497, coord: '505|497', player: { id: '2000001', name: 'EnemyName' } });
  assert.deepEqual(Object.fromEntries(Object.entries(report.defenderUnits).filter(([, count]) => count > 0)), { spear: 1869, sword: 1850, heavy: 254, ram: 25, catapult: 500 });
  assert.deepEqual(Object.values(report.defenderLosses).filter((count) => count > 0), []);
  assert.equal(report.buildings.wall, 20);
  assert.equal(report.morale, 48);
  assert.equal(parseUnitLosses(reportPage(liveFixture), 'attack_info_att_units').spy, 0);
  assert.deepEqual(report.defenderBuffs, { units: { spear: 5, sword: 5, heavy: 10 }, wallEffectiveness: 0 });
  assert.deepEqual(parseReportBuffs(reportPage(liveFixture), 'attack_info_att'), { units: { axe: 10 }, wallEffectiveness: 0 }, 'the attacker\'s row is separate');
  assert.equal(parseReportBuffs(reportPage('<table id="attack_info_def"><tr><td>Defender:</td></tr></table>')), null);
});

test('returns null for losses when the table has only a Quantity row', () => {
  const document = reportPage('<table id="attack_info_def_units"><tr><td>Quantity:</td><td class="unit-item unit-item-spear">5</td></tr></table>');
  assert.deepEqual(parseUnitTable(document, 'attack_info_def_units'), { spear: 5 });
  assert.equal(parseUnitLosses(document, 'attack_info_def_units'), null);
});

const battleFixture = await readFile(new URL('../fixtures/shared/battle-report.html', import.meta.url), 'utf8');

test('reads a battle report: survivors, buffs added up per unit and the wall the rams left', () => {
  const report = parseReport(reportPage(battleFixture));
  assert.deepEqual(Object.fromEntries(Object.entries(report.defenderUnits).filter(([, count]) => count > 0)), { spear: 5073, sword: 4735, spy: 137, heavy: 56, ram: 37, knight: 1 });
  assert.equal(report.defenderLosses.spear, 2661);
  assert.deepEqual(report.defenderBuffs, { units: { sword: 45, heavy: 10, spear: 30 }, wallEffectiveness: 0 });
  assert.deepEqual(report.ramDamage, { from: 5, to: 0 });
  assert.equal(report.buildings, null, 'no building intel');
  assert.equal(report.morale, 38);
  assert.equal(parseRamDamage(reportPage(liveFixture)), null, 'a scout report has no ram damage');
});
