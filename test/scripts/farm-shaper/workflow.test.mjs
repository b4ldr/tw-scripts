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
    <select name="building"><option value="main">Headquarters</option><option value="barracks">Barracks</option><option value="smith">Smithy</option><option value="place">Rally point</option></select>
    <button type="submit" id="troop_confirm_submit">Send</button>
  </form>`;

// Stands in for a browser tab opened with window.open: navigate() loads a new page (a new document).
function fakeTab(url, name, html) {
  const tab = { url, name, closed: false, document: null };
  tab.navigate = (pageHtml) => {
    const page = new Window({ url });
    page.document.body.innerHTML = pageHtml;
    tab.document = page.document;
  };
  tab.navigate(html);
  return tab;
}

test('plans from a scout report, opens attacks in tabs and fills them', async () => {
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

  // Rally point: the batch button opens one tab per attack; this tab fills each as it loads.
  const rally = gameWindow('https://en1.example/game.php?village=1001&target=2002&screen=place', rallyHtml, report.snapshot());
  const tabs = [];
  const openedOrder = [];
  rally.window.open = (url, name) => { const tab = fakeTab(url, name, rallyHtml); openedOrder.push([url, name]); tabs[Number(name.split('_')[2])] = tab; return tab; };
  const rallyPanel = await runFarmShaper(rally.window);
  try {
    assert.deepEqual([...rallyPanel.querySelectorAll('[data-batch]')].map((button) => button.textContent), ['Open attacks 1–4']);
    rallyPanel.querySelector('[data-batch="0"]').click();
    // Opened last attack first, so the last tab holds attack 1.
    assert.deepEqual(openedOrder, [3, 2, 1, 0].map((index) => ['https://en1.example/game.php?village=1001&target=2002&screen=place', `farmshaper_2002_${index}`]));
    rallyPanel.attackTabs.tick();
    const first = tabs[0].document;
    assert.equal(first.getElementById('unit_input_catapult').value, '10');
    assert.equal(first.getElementById('unit_input_ram').value, '7');
    assert.equal(first.activeElement, first.getElementById('unit_input_catapult'));
    assert.equal(tabs[2].document.getElementById('unit_input_catapult').value, '17');
    const states = () => [...rallyPanel.querySelectorAll('[data-state]')].map((cell) => cell.textContent);
    assert.deepEqual(states(), ['Troops filled: press Enter', 'Troops filled: press Enter', 'Troops filled: press Enter: Not enough troops: catapult 15/17', 'Troops filled: press Enter']);

    // Enter on the rally point: the tab shows the confirmation page and the catapult target is set.
    tabs[0].navigate(confirmHtml);
    rallyPanel.attackTabs.tick();
    const select = tabs[0].document.querySelector('select[name="building"]');
    assert.equal(select.value, 'barracks');
    assert.equal(tabs[0].document.activeElement, tabs[0].document.getElementById('troop_confirm_submit'));
    assert.equal(states()[0], 'Target set: press Enter to send');
    assert.equal(createPlanStore(rally.window.localStorage, 'en1').getPlan('2002').next, 1);

    // Enter again: the attack is sent and the tab is back on the rally point. Nothing is refilled.
    tabs[0].navigate(rallyHtml);
    rallyPanel.attackTabs.tick();
    assert.equal(states()[0], 'Sent');
    assert.equal(tabs[0].document.getElementById('unit_input_catapult').value, '');

    // A refused attack comes back with the game's error; a closed tab is reported.
    tabs[1].navigate(confirmHtml);
    rallyPanel.attackTabs.tick();
    tabs[1].navigate(`<div class="error_box">Not enough units</div>${rallyHtml}`);
    tabs[3].closed = true;
    rallyPanel.attackTabs.tick();
    assert.deepEqual(states().slice(1), ['Not enough units', 'Troops filled: press Enter: Not enough troops: catapult 15/17', 'Tab closed']);
  } finally {
    rallyPanel.attackTabs.stop();
  }

  // Running the script by hand on a confirmation page in an attack tab also works.
  const confirm = gameWindow('https://en1.example/game.php?village=1001&screen=place&try=confirm', confirmHtml, rally.snapshot());
  confirm.window.name = 'farmshaper_2002_2';
  const result = await runFarmShaper(confirm.window);
  assert.equal(result.wave.target, 'main');
  assert.equal(confirm.window.document.querySelector('select[name="building"]').value, 'main');
  assert.equal(createPlanStore(confirm.window.localStorage, 'en1').getPlan('2002').next, 3);
});

test('reports blocked pop-ups and splits large plans into batches of 20', async () => {
  const waves = Array.from({ length: 45 }, () => ({ target: 'main', units: { catapult: 2 } }));
  const store = [['farm-shaper:v1:en1:plan:2002', JSON.stringify({ target: { id: '2002', name: 'Barb', coord: '503|504' }, waves, next: 22 })]];
  const rally = gameWindow('https://en1.example/game.php?village=1001&target=2002&screen=place', rallyHtml, store);
  let allowed = 3;
  const opened = [];
  rally.window.open = (url, name) => { opened.push(name); return allowed-- > 0 ? fakeTab(url, name, rallyHtml) : null; };
  const panel = await runFarmShaper(rally.window);
  try {
    assert.deepEqual([...panel.querySelectorAll('[data-batch]')].map((button) => button.textContent), ['Open attacks 1–20', 'Open attacks 21–40', 'Open attacks 41–45']);
    assert.equal(rally.window.document.activeElement, panel.querySelector('[data-batch="1"]'));
    panel.querySelector('[data-batch="1"]').click();
    assert.match(panel.querySelector('[data-status]').textContent, /Opened 3 of 20 tabs: the browser blocked the rest\. Don't send these yet/);
    assert.deepEqual(opened, ['farmshaper_2002_39', 'farmshaper_2002_38', 'farmshaper_2002_37', 'farmshaper_2002_36']);
    assert.equal(panel.querySelector('tr[data-wave="36"] [data-state]').textContent, 'Pop-up blocked');
    assert.equal(rally.messages.length, 1);
  } finally {
    panel.attackTabs.stop();
  }
});

test('refuses to set a catapult target for a different village or a tab it did not open', async () => {
  const store = [['farm-shaper:v1:en1:plan:2002', JSON.stringify({ target: { id: '2002', name: 'Barb', coord: '503|504' }, waves: [{ target: 'barracks', units: { catapult: 5 } }], next: 0 })]];
  const confirm = gameWindow('https://en1.example/game.php?screen=place&try=confirm', confirmHtml.replace('data-id="2002"', 'data-id="3003"'), store);
  confirm.window.name = 'farmshaper_2002_0';
  await assert.rejects(runFarmShaper(confirm.window), /not going to Barb/);
  assert.equal(confirm.window.document.querySelector('select[name="building"]').value, 'main');
  const unnamed = gameWindow('https://en1.example/game.php?screen=place&try=confirm', confirmHtml, store);
  await assert.rejects(runFarmShaper(unnamed.window), /not opened by Farm Shaper/);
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
