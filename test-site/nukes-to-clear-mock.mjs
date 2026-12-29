// Mock of the pages Nukes to Clear runs on: a saved village overview (your village) and saved reports on an enemy
// village: a scout report, a scout report that didn't see the buildings (no wall) and a battle report whose rams
// flattened the wall. Nothing here talks to Tribal Wars: the unit stats are en158's, fixed below.
import { runNukesToClear } from '../src/scripts/nukes-to-clear/nukes-to-clear.mjs';
import { isTestHost } from './test-host.mjs';

export const MOCK_WORLD = 'mock-world';
const stat = (attack, defense, defense_cavalry, defense_archer) => ({ attack, defense, defense_cavalry, defense_archer });
// get_unit_info battle stats of en158 (no archers, with paladin).
export const MOCK_UNIT_STATS = {
  spear: stat(10, 15, 45, 20), sword: stat(25, 50, 25, 40), axe: stat(40, 10, 5, 10), spy: stat(0, 2, 1, 2),
  light: stat(130, 30, 40, 30), heavy: stat(150, 200, 80, 180), ram: stat(2, 20, 50, 20), catapult: stat(100, 100, 50, 100),
  knight: stat(150, 250, 400, 150), snob: stat(30, 100, 50, 100), militia: stat(0, 15, 45, 25),
};

// The get_config part the script reads: en158's night bonus, 0:00–8:00 with double defence.
export const MOCK_CONFIG = { night: { active: '1', start_hour: '0', end_hour: '8', def_factor: '2' } };

export const MOCK_PAGES = {
  overview: { label: 'Village overview (your village)', screen: 'overview', search: '', part: '#show_units, #show_effects' },
  report: { label: 'Scout report (enemy village)', screen: 'report', search: '&view=3000001', part: 'body' },
  reportNoBuildings: { label: 'Scout report, buildings not seen (wall estimated)', screen: 'report', search: '&view=3000003', part: 'body' },
  battleReport: { label: 'Battle report (losses, wall rammed)', screen: 'report', search: '&view=3000002', part: 'body' },
};

// Only the part of a saved page the script reads: the game's stylesheets, scripts and fixed bars would cover the mock.
export function pagePart(window, html, selector) {
  const page = new window.DOMParser().parseFromString(html, 'text/html');
  for (const element of page.querySelectorAll('script, style, link')) element.remove();
  // The Units widget holds a row set per group (all, home, support, away, moving); the game's script shows one. Keep All.
  for (const row of page.querySelectorAll('#unit_overview_table tbody tr')) {
    if (/_unit\b/.test(row.className) && !row.classList.contains('all_unit')) row.remove();
  }
  const group = page.querySelector('#unit_overview_table .units-widget-group');
  if (group) group.textContent = 'All';
  return [...page.querySelectorAll(selector)].map((element) => element.outerHTML).join('');
}

// Shows one of the saved pages and stands in for game_data and the game's success message.
export function mountNukesToClearMock(window, { fixtures, page = 'overview' }) {
  if (!isTestHost(window.location)) throw new Error('The Nukes to Clear mock runs only on localhost or the published test site.');
  const document = window.document;
  const choice = MOCK_PAGES[page] ? page : 'overview';
  const { screen, search, part } = MOCK_PAGES[choice];
  window.history.replaceState(null, '', `${window.location.pathname}?screen=${screen}${search}`);
  window.game_data = { world: MOCK_WORLD, screen, village: { id: 2116, name: 'Village 2116', buildings: { wall: '20' } } };
  window.UI = {
    SuccessMessage: (message) => { document.getElementById('mock-status').textContent = message; },
    ErrorMessage: (message) => { document.getElementById('mock-status').textContent = message; },
  };
  document.getElementById('nukes-to-clear')?.remove();

  const root = document.getElementById('mock-page');
  root.innerHTML = `
    <section class="mock-tools">
      <h2>${MOCK_PAGES[choice].label}</h2>
      <p>${Object.entries(MOCK_PAGES).map(([id, { label }]) => `<button type="button" data-mock-page="${id}"${id === choice ? ' disabled' : ''}>${label}</button>`).join(' ')}</p>
      <p><button type="button" class="mock-run" id="mock-run">Run Nukes to Clear</button> stands in for your quickbar link.</p>
      <p id="mock-status" role="status"></p>
    </section>
    <section class="mock-game" id="mock-content">${part === 'body' ? pagePart(window, fixtures[choice], 'body').replace(/^<body[^>]*>|<\/body>$/g, '') : pagePart(window, fixtures[choice], part)}</section>
  `;
  const run = () => runNukesToClear(window, { loadUnits: async () => MOCK_UNIT_STATS, loadConfig: async () => MOCK_CONFIG });
  root.querySelector('#mock-run').addEventListener('click', () => run().catch((error) => { document.getElementById('mock-status').textContent = error.message; }));
  for (const button of root.querySelectorAll('[data-mock-page]')) {
    button.addEventListener('click', () => mountNukesToClearMock(window, { fixtures, page: button.getAttribute('data-mock-page') }));
  }
  return { page: choice, run };
}
