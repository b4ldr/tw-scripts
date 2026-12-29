import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Window } from 'happy-dom';
import { runNukesToClear } from '../../../src/scripts/nukes-to-clear/nukes-to-clear.mjs';
import { mountNukesToClear, percentLost } from '../../../src/scripts/nukes-to-clear/nuke-ui.mjs';
import { createNukeSettings, DEFAULT_NUKE, normaliseNuke } from '../../../src/scripts/nukes-to-clear/settings.mjs';
import { readSource } from '../../../src/scripts/nukes-to-clear/sources.mjs';

const overview = await readFile(new URL('../../fixtures/shared/village-overview.html', import.meta.url), 'utf8');
const scoutReport = await readFile(new URL('../../fixtures/shared/scout-report.html', import.meta.url), 'utf8');
const battleReport = await readFile(new URL('../../fixtures/shared/battle-report.html', import.meta.url), 'utf8');

const stat = (attack, defense, defense_cavalry, defense_archer) => ({ attack, defense, defense_cavalry, defense_archer });
const unitStats = {
  spear: stat(10, 15, 45, 20), sword: stat(25, 50, 25, 40), axe: stat(40, 10, 5, 10), spy: stat(0, 2, 1, 2),
  light: stat(130, 30, 40, 30), heavy: stat(150, 200, 80, 180), ram: stat(2, 20, 50, 20), catapult: stat(100, 100, 50, 100),
  knight: stat(150, 250, 400, 150), snob: stat(30, 100, 50, 100), militia: stat(0, 15, 45, 25),
};
const STACK = { spear: 20000, sword: 20000, heavy: 5000 };

function gamePage({ screen, search = '', html = '', village = { id: 2116, name: 'Village 2116', buildings: { wall: '20' } } }) {
  const window = new Window({ url: `https://world.example/game.php?village=2116&screen=${screen}${search}` });
  window.document.body.innerHTML = html;
  window.game_data = { world: 'xx1', screen, village };
  window.fetch = () => assert.fail('Unexpected network request');
  return window;
}

function memorySettings() {
  const window = new Window();
  return createNukeSettings(window.localStorage, 'xx1');
}

test('on the village overview it counts the troops in the village and the wall from game_data', () => {
  const source = readSource(gamePage({ screen: 'overview', html: overview }));
  assert.equal(source.kind, 'own');
  assert.equal(source.title, 'Your village: Village 2116');
  assert.equal(source.units.spear, 37989);
  assert.equal(source.units.heavy, 7775);
  assert.equal(source.wall, 20);
  assert.equal(source.morale, 100);
  assert.deepEqual(source.buffs, { units: { spear: 40, sword: 30 }, wallEffectiveness: 9 });
});

test('on a report it counts the defending troops left after the losses and the scouted wall', () => {
  const source = readSource(gamePage({ screen: 'report', search: '&view=3000001', html: scoutReport }));
  assert.equal(source.kind, 'enemy');
  assert.equal(source.title, 'Enemy: Enemy village (505|497)');
  assert.deepEqual(Object.fromEntries(Object.entries(source.units).filter(([, count]) => count > 0)), { spear: 1869, sword: 1850, heavy: 254, ram: 25, catapult: 500 });
  assert.equal(source.wall, 20);
  assert.equal(source.morale, 48, 'the report\'s morale');
  assert.deepEqual(source.buffs, { units: { spear: 5, sword: 5, heavy: 10 }, wallEffectiveness: 0 });
});

test('subtracts the losses on a battle report and leaves the wall empty when it was not scouted', () => {
  const html = `<table id="attack_info_def_units"><tr><td>Quantity:</td><td class="unit-item unit-item-spear">500</td><td class="unit-item unit-item-sword">300</td></tr>
    <tr><td>Losses:</td><td class="unit-item unit-item-spear">120</td><td class="unit-item unit-item-sword">300</td></tr></table>`;
  const source = readSource(gamePage({ screen: 'report', search: '&view=1', html }));
  assert.deepEqual(source.units, { spear: 380, sword: 0 });
  assert.equal(source.wall, null);
});

test('explains what is missing on a report list or a report without the defending troops', () => {
  assert.throws(() => readSource(gamePage({ screen: 'report' })), /Open a report first/);
  assert.throws(() => readSource(gamePage({ screen: 'report', search: '&view=1', html: '<p>Trade report</p>' })), /doesn't show the defending troops/);
  assert.throws(() => readSource(gamePage({ screen: 'overview', html: '<p>No widgets</p>' })), /Units widget is not on this page/);
});

test('from any other page it opens the village overview', async () => {
  const window = gamePage({ screen: 'map' });
  let opened = null;
  window.location.assign = (url) => { opened = url; };
  assert.equal(await runNukesToClear(window, { loadUnits: () => assert.fail('No stats needed'), loadConfig: () => assert.fail('No config needed') }), null);
  assert.equal(opened, 'https://world.example/game.php?village=2116&screen=overview');
});

test('counts the nukes for your example stack: cleared by nuke 6', () => {
  const window = new Window();
  const counter = mountNukesToClear(window.document, { source: { title: 'Test', note: 'Note.', units: STACK, wall: 20 }, unitStats, settings: memorySettings() });
  assert.equal(counter.count.clearedBy, 6);
  assert.match(counter.element.querySelector('[data-headline]').textContent, /Cleared by nuke 6: the village takes 5 nukes first/);
  assert.equal(counter.element.querySelector('[data-defence]').textContent, 'Spear: 20000, Sword: 20000, HC: 5000');
  const table = counter.element.querySelector('[data-table]');
  const list = counter.element.querySelector('[data-list]');
  assert.equal(table.hidden, true, 'the table waits for Verbose');
  const lines = [...list.querySelectorAll('li')].map((item) => item.textContent);
  assert.equal(lines.length, 6);
  assert.equal(lines[0], 'Nuke lost. It kills 10% of the defenders. Wall 20 → 19.');
  assert.equal(lines[5], 'Village cleared. The nuke loses 91% of its troops.');

  counter.element.querySelector('form').elements.verbose.checked = true;
  counter.update();
  assert.equal(table.hidden, false);
  assert.equal(list.hidden, true);
  const rows = [...counter.element.querySelectorAll('[data-rounds] tr')].map((row) => [...row.cells].map((cell) => cell.textContent));
  assert.equal(rows.length, 6);
  assert.deepEqual(rows[0], ['Nuke lost', '20', 'All', 'Spear: 17933, Sword: 17933, HC: 4483', '19']);
  assert.deepEqual(rows[5], ['Village cleared', '0', 'Axe: 5465, LC: 2733, Ram: 273', 'None', '-']);
});

test('gives the share of troops lost as a whole percent', () => {
  assert.equal(percentLost({ spear: 200 }, {}), '0%');
  assert.equal(percentLost({ spear: 1000 }, { spear: 3 }), 'under 1%');
  assert.equal(percentLost({ spear: 300, sword: 100 }, { spear: 100, sword: 34 }), '34%');
});

test('estimates a missing wall as 20, recounts when the wall or the nuke changes, and asks for missing values', () => {
  const window = new Window();
  const counter = mountNukesToClear(window.document, { source: { title: 'Test', note: 'Note.', units: STACK, wall: null }, unitStats, settings: memorySettings() });
  const form = counter.element.querySelector('form');
  assert.match(counter.element.querySelector('[data-wall-missing]').textContent, /20 is an estimate/);
  assert.equal(form.elements.wall.value, '20', 'a missing wall counts as level 20');
  assert.equal(counter.count.clearedBy, 6);
  form.elements.wall.value = '';
  assert.equal(counter.update(), null);
  assert.match(counter.element.querySelector('[data-headline]').textContent, /Enter a wall level/);
  form.elements.wall.value = '0';
  assert.equal(counter.update().clearedBy, 5);
  for (const unit of ['axe', 'light', 'ram']) form.elements[`nuke-${unit}`].value = '0';
  assert.equal(counter.update(), null);
  assert.match(counter.element.querySelector('[data-headline]').textContent, /Enter the units of one nuke/);
  assert.equal(form.elements['nuke-spy'], undefined);
  form.elements['nuke-axe'].value = '100000';
  assert.equal(counter.update(), null);
  assert.match(counter.element.querySelector('[data-headline]').textContent, /Enter up to 99999 of each unit/);
  assert.equal(form.elements['nuke-axe'].max, '99999');
  assert.ok(['wall', 'luck', 'morale'].every((name) => form.elements[name].classList.contains('nukes-to-clear-short')));
});

test('saves the nuke for the world and offers only units with attack', () => {
  const window = new Window();
  const settings = createNukeSettings(window.localStorage, 'xx1');
  assert.deepEqual(settings.load(unitStats), DEFAULT_NUKE);
  const counter = mountNukesToClear(window.document, { source: { title: 'Test', note: 'Note.', units: {}, wall: 5 }, unitStats, settings });
  counter.element.querySelector('form').elements['nuke-axe'].value = '7000';
  counter.element.querySelector('[data-save]').click();
  assert.deepEqual(settings.load(unitStats), { axe: 7000, light: 3000, ram: 300 });
  assert.deepEqual(createNukeSettings(window.localStorage, 'xx2').load(unitStats), DEFAULT_NUKE, 'other worlds keep their own nuke');
  assert.deepEqual(normaliseNuke({ axe: '12.7', spy: 5, light: -3, dragon: 1 }, unitStats), { axe: 12 });
  assert.deepEqual(normaliseNuke({ axe: 250000 }, unitStats), { axe: 99999 }, 'a saved nuke is capped at five digits');
  const noCavalry = { axe: unitStats.axe, ram: unitStats.ram };
  assert.deepEqual(settings.load(noCavalry), { axe: 7000, ram: 300 });
});

test('runs end to end on the village overview with the world stats it loads', async () => {
  const window = gamePage({ screen: 'overview', html: overview });
  const counter = await runNukesToClear(window, { loadUnits: async () => unitStats, loadConfig: async () => ({}) });
  assert.ok(window.document.getElementById('nukes-to-clear'));
  assert.equal(counter.count.result, 'cleared');
  assert.ok(counter.count.clearedBy > 1);
  await assert.rejects(runNukesToClear(window, { loadUnits: async () => unitStats, loadConfig: async () => ({}) }), /already open/);
});

test('with Boost wall every nuke meets wall 20: your example stack then takes 8 nukes', () => {
  const window = new Window();
  const counter = mountNukesToClear(window.document, { source: { title: 'Test', note: 'Note.', units: STACK, wall: 5 }, unitStats, settings: memorySettings() });
  const form = counter.element.querySelector('form');
  assert.equal(counter.count.clearedBy, 5, 'wall 5 carried over');
  form.elements.boostWall.checked = true;
  const boosted = counter.update();
  assert.equal(boosted.clearedBy, 8);
  assert.ok(boosted.rounds.every((round) => round.wallBefore === 20));
  assert.equal(form.elements.wall.disabled, true);
  form.elements.boostWall.checked = false;
  assert.equal(counter.update().clearedBy, 5);
  assert.equal(form.elements.wall.disabled, false);
});

test('counts with the luck you enter for every nuke, and refuses luck outside -25% to +25%', () => {
  const window = new Window();
  const counter = mountNukesToClear(window.document, { source: { title: 'Test', note: 'Note.', units: STACK, wall: 20 }, unitStats, settings: memorySettings() });
  const form = counter.element.querySelector('form');
  assert.equal(form.elements.luck.value, '0');
  form.elements.luck.value = '-25';
  const worst = counter.update();
  form.elements.luck.value = '25';
  const best = counter.update();
  assert.ok(worst.clearedBy > 6 && best.clearedBy < 6, `${worst.clearedBy} and ${best.clearedBy} nukes`);
  form.elements.luck.value = '30';
  assert.equal(counter.update(), null);
  assert.match(counter.element.querySelector('[data-headline]').textContent, /Enter luck from -25% to \+25%/);
});

test('starts with the morale of the source, recounts when it changes and refuses morale outside 1% to 100%', () => {
  const window = new Window();
  const counter = mountNukesToClear(window.document, { source: { title: 'Test', note: 'Note.', units: STACK, wall: 20, morale: 50 }, unitStats, settings: memorySettings() });
  const form = counter.element.querySelector('form');
  assert.equal(form.elements.morale.value, '50');
  const low = counter.count.clearedBy;
  form.elements.morale.value = '100';
  assert.equal(counter.update().clearedBy, 6);
  assert.ok(low > 6, `${low} nukes at 50% morale`);
  form.elements.morale.value = '0';
  assert.equal(counter.update(), null);
  assert.match(counter.element.querySelector('[data-headline]').textContent, /Enter morale from 1% to 100%/);
});

test('with Night bonus the defence is multiplied by the world\'s factor, so more nukes are needed', () => {
  const window = new Window();
  const night = { active: true, startHour: 0, endHour: 8, defenceFactor: 2 };
  const counter = mountNukesToClear(window.document, { source: { title: 'Test', note: 'Note.', units: STACK, wall: 20 }, unitStats, night, settings: memorySettings() });
  const form = counter.element.querySelector('form');
  const nightLabel = form.elements.night.closest('label');
  assert.equal(nightLabel.textContent.trim(), 'Night bonus');
  assert.equal(nightLabel.title, 'Defence ×2 for every nuke');
  assert.equal(nightLabel.previousElementSibling, form.elements.boostWall.closest('label'), 'next to Boost wall');
  assert.equal(form.elements.boostWall.closest('label').title, 'Wall level 20 for every nuke');
  assert.equal(counter.count.clearedBy, 6, 'off to start with');
  form.elements.night.checked = true;
  const atNight = counter.update();
  assert.ok(atNight.clearedBy > 6, `${atNight.clearedBy} nukes at night`);
  const noNight = mountNukesToClear(new Window().document, { source: { title: 'Test', note: 'Note.', units: STACK, wall: 20 }, unitStats, settings: memorySettings() });
  assert.equal(noNight.element.querySelector('form').elements.night, undefined, 'no box on a world without a night bonus');
});

test('fills in the defence buffs from the page; each one makes the village take more nukes', () => {
  const window = new Window();
  const buffs = { units: { spear: 40, sword: 30 }, wallEffectiveness: 9 };
  const counter = mountNukesToClear(window.document, { source: { title: 'Test', note: 'Note.', units: STACK, wall: 20, buffs }, unitStats, settings: memorySettings() });
  const form = counter.element.querySelector('form');
  assert.equal(form.elements['buff-spear'].value, '40');
  assert.equal(form.elements['buff-sword'].value, '30');
  assert.equal(form.elements['buff-heavy'].value, '0');
  assert.equal(form.elements.wallEffectiveness.value, '9');
  assert.equal(form.elements.flag.value, '0');
  const buffed = counter.count.clearedBy;
  assert.ok(buffed > 6, `${buffed} nukes with the buffs`);
  form.elements.flag.value = '10';
  assert.ok(counter.update().clearedBy >= buffed, 'a flag adds defence');
  for (const name of ['buff-spear', 'buff-sword', 'wallEffectiveness', 'flag']) form.elements[name].value = '0';
  assert.equal(counter.update().clearedBy, 6, 'no buffs: your example stack again');
  form.elements.flag.value = '-150';
  assert.equal(counter.update(), null);
  assert.match(counter.element.querySelector('[data-headline]').textContent, /Enter each buff as a percent/);
});

test('on a battle report it counts the survivors against the wall the rams left', () => {
  const window = gamePage({ screen: 'report', search: '&view=3000002', html: battleReport });
  const source = readSource(window);
  assert.deepEqual(Object.fromEntries(Object.entries(source.units).filter(([, count]) => count > 0)), { spear: 2412, sword: 2251, spy: 65, heavy: 27, ram: 18 });
  assert.equal(source.wall, 0, 'downgraded from level 5 to level 0');
  assert.equal(source.morale, 38);
  const counter = mountNukesToClear(window.document, { source, unitStats, settings: memorySettings() });
  assert.equal(counter.element.querySelector('form').elements['buff-sword'].value, '45');
  assert.equal(counter.element.querySelector('[data-wall-missing]'), null);
  assert.equal(counter.count.result, 'cleared');
});
