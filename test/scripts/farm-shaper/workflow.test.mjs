import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Window } from 'happy-dom';
import { runFarmShaper } from '../../../src/scripts/farm-shaper/farm-shaper.mjs';
import { createPlanStore } from '../../../src/scripts/farm-shaper/plan-store.mjs';

const fixture = await readFile(new URL('../../fixtures/farm-shaper/scout-report.html', import.meta.url), 'utf8');
const units = ['spear', 'sword', 'axe', 'spy', 'light', 'heavy', 'ram', 'catapult', 'knight', 'snob'];
const unitXml = `<config>${units.map((unit) => `<${unit}><speed>${unit === 'ram' || unit === 'catapult' ? 30 : 10}</speed></${unit}>`).join('')}</config>`;

function gameWindow(url, html, storage) {
  const window = new Window({ url });
  if (storage) for (const [key, value] of storage) window.localStorage.setItem(key, value);
  window.document.body.innerHTML = html;
  window.game_data = { world: 'en1', village: { id: 1001, name: 'Home', x: 500, y: 500, coord: '500|500' } };
  window.fetch = async (requestUrl) => ({ ok: true, status: 200, text: async () => (String(requestUrl).includes('get_unit_info') ? unitXml : '<config></config>') });
  const messages = [];
  window.UI = { SuccessMessage: (message) => messages.push(['success', message]), ErrorMessage: (message) => messages.push(['error', message]) };
  return { window, messages, snapshot: () => Object.entries({ ...window.localStorage }).filter(([key]) => key.startsWith('farm-shaper') || key.startsWith('tw-scripts')) };
}

const rallyHtml = `
  <form id="command-data-form">
    <input class="target-input-field" value="503|504">
    ${units.map((unit) => `<input id="unit_input_${unit}" name="${unit}" value=""><a id="units_entry_all_${unit}">(${unit === 'catapult' ? 15 : 100})</a>`).join('')}
  </form>`;
const confirmHtml = `
  <form id="command-data-form">
    <span class="village_anchor" data-id="2002"><a>Barbarian village (503|504) K55</a></span>
    <select name="building"><option value="main">Headquarters</option><option value="barracks">Barracks</option><option value="smith">Smithy</option></select>
  </form>`;

test('plans from a scout report, fills the rally point and sets the catapult target', async () => {
  const report = gameWindow('https://en1.example/game.php?village=1001&screen=report&mode=all&view=777', fixture);
  let destination;
  report.window.location.assign = (url) => { destination = url; };
  const panel = await runFarmShaper(report.window);
  assert.match(panel.querySelector('h2').textContent, /Barbarian village \(503\|504\)/);
  assert.match(panel.querySelector('[data-summary]').textContent, /Ram travel time from 500\|500: 2:30:00/);
  const waves = [...panel.querySelectorAll('[data-waves] tr')].map((row) => [...row.children].map((cell) => cell.textContent));
  assert.deepEqual(waves[0], ['1', 'Barracks', '3 → 2, wall 3 → 0', '2 Cat, 7 Ram']);
  assert.equal(waves.length, 13);
  assert.match(panel.querySelector('[data-totals]').textContent, /29 Cat, 7 Ram in 13 attacks/);
  assert.equal(panel.querySelector('[data-warnings]').hidden, true);

  // Player switches to fewest attacks and keeps the smithy: the plan updates immediately.
  const form = panel.querySelector('form');
  form.elements.strategy.value = 'fewest-attacks';
  form.elements['target-smith'].value = 'keep';
  form.dispatchEvent(new report.window.Event('change', { bubbles: true }));
  assert.equal(panel.querySelectorAll('[data-waves] tr').length, 4);
  assert.deepEqual([...panel.querySelectorAll('[data-waves] tr:nth-child(3) td')].map((cell) => cell.textContent), ['3', 'Headquarters', '5 → 1', '17 Cat']);

  panel.querySelector('[data-open]').click();
  assert.equal(destination, 'https://en1.example/game.php?village=1001&target=2002&screen=place');
  const saved = createPlanStore(report.window.localStorage, 'en1').getPlan('2002');
  assert.equal(saved.waves.length, 4);
  assert.equal(saved.next, 0);

  const rally = gameWindow('https://en1.example/game.php?village=1001&target=2002&screen=place', rallyHtml, report.snapshot());
  rally.window.document.getElementById('unit_input_spear').value = '3';
  const rallyPanel = await runFarmShaper(rally.window);
  assert.match(rallyPanel.querySelector('tr.farm-shaper-next').textContent, /Barracks/);
  rallyPanel.querySelector('[data-fill="0"]').click();
  assert.equal(rally.window.document.getElementById('unit_input_catapult').value, '10');
  assert.equal(rally.window.document.getElementById('unit_input_ram').value, '7');
  assert.equal(rally.window.document.getElementById('unit_input_spear').value, '');
  assert.deepEqual(rally.messages, [['success', 'Attack 1 (Barracks) filled.']]);
  assert.equal(rally.window.document.getElementById('farm-shaper'), null);

  const confirm = gameWindow('https://en1.example/game.php?village=1001&screen=place&try=confirm', confirmHtml, rally.snapshot());
  const result = await runFarmShaper(confirm.window);
  assert.equal(result.wave.target, 'barracks');
  assert.equal(confirm.window.document.querySelector('select[name="building"]').value, 'barracks');
  const store = createPlanStore(confirm.window.localStorage, 'en1');
  assert.equal(store.getPlan('2002').next, 1);
  assert.equal(store.getPending(), null);

  // The next run at the rally point suggests attack 2 and reports troop shortages.
  const again = gameWindow('https://en1.example/game.php?village=1001&target=2002&screen=place', rallyHtml, confirm.snapshot());
  const againPanel = await runFarmShaper(again.window);
  assert.match(againPanel.querySelector('tr.farm-shaper-next').textContent, /Rally point/);
  againPanel.querySelector('[data-fill="2"]').click();
  assert.deepEqual(again.messages, [['error', 'Attack 3 (Headquarters) filled. Not enough troops: catapult 15/17.']]);
});

test('refuses to set a catapult target for a different village', async () => {
  const store = [['farm-shaper:v1:en1:plan:2002', JSON.stringify({ target: { id: '2002', name: 'Barb', coord: '503|504' }, waves: [{ target: 'main', units: { catapult: 5 } }], next: 0 })], ['farm-shaper:v1:en1:pending', JSON.stringify({ targetId: '2002', index: 0 })]];
  const confirm = gameWindow('https://en1.example/game.php?screen=place&try=confirm', confirmHtml.replace('data-id="2002"', 'data-id="3003"'), store);
  await assert.rejects(runFarmShaper(confirm.window), /not going to Barb/);
  assert.equal(confirm.window.document.querySelector('select[name="building"]').value, 'main');
});

test('explains what to do on unsupported pages and reports without scouted buildings', async () => {
  const other = gameWindow('https://en1.example/game.php?screen=overview', '');
  await assert.rejects(runFarmShaper(other.window), /Open a scout report/);
  const rally = gameWindow('https://en1.example/game.php?screen=place&target=9', rallyHtml.replace('503|504', '1|1'));
  await assert.rejects(runFarmShaper(rally.window), /No saved plan/);
  const empty = gameWindow('https://en1.example/game.php?screen=report&view=5', fixture.replace(/<input type="hidden"[^>]*>/, '').replace(/<table id="attack_spy_buildings_left">[\s\S]*<\/table>/, ''));
  await assert.rejects(runFarmShaper(empty.window), /no scouted buildings/);
});

test('still opens with standard rules when world settings cannot be loaded', async () => {
  const report = gameWindow('https://en1.example/game.php?screen=report&view=777', fixture);
  report.window.fetch = async () => { throw new Error('offline'); };
  const panel = await runFarmShaper(report.window);
  assert.equal(panel.querySelectorAll('[data-waves] tr').length, 13);
  assert.deepEqual(report.messages, [['error', 'World settings could not be loaded; using standard rules.']]);
});
