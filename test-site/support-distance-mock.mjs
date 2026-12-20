// Mock of the rally point Troops tab for Support Distance. Nothing here talks to Tribal Wars:
// the Defenses table comes from a saved page (or one you paste), and band limits are saved in this
// browser's localStorage under a mock world name.
import { parseCoordinates } from '../src/shared/coordinates.mjs';
import { escapeHtml } from '../src/shared/tribal-wars-ui.mjs';
import { createSettingsStore } from '../src/scripts/support-distance/settings.mjs';
import { readSupportRows } from '../src/scripts/support-distance/support-rows.mjs';
import { mountSupportPanel } from '../src/scripts/support-distance/support-ui.mjs';
import { isTestHost } from './test-host.mjs';

export const MOCK_WORLD = 'mock-world';
const STATE_KEY = 'support-distance-mock:v1';
// The village the sample page was saved from.
export const SAMPLE_VILLAGE = { id: 22456, name: '0398 Masada', x: 352, y: 473, coord: '352|473' };

function loadState(window) {
  try {
    const state = JSON.parse(window.localStorage.getItem(STATE_KEY) ?? 'null');
    if (state && typeof state === 'object') return { tableHtml: typeof state.tableHtml === 'string' ? state.tableHtml : null, coord: typeof state.coord === 'string' ? state.coord : null };
  } catch {
    // start fresh
  }
  return { tableHtml: null, coord: null };
}

function saveState(window, state) {
  window.localStorage.setItem(STATE_KEY, JSON.stringify(state));
}

export function resetMock(window) {
  const prefix = `support-distance:v1:${MOCK_WORLD}:`;
  for (const key of Object.keys(window.localStorage)) if (key.startsWith(prefix)) window.localStorage.removeItem(key);
  window.localStorage.removeItem(STATE_KEY);
}

// Stands in for game_data and the game's UI.SuccessMessage / UI.ErrorMessage.
function installGameGlobals(window, messages, village) {
  window.game_data = { world: MOCK_WORLD, screen: 'place', mode: 'units', village: { ...village } };
  const show = (type) => (message) => {
    const item = window.document.createElement('li');
    item.className = `mock-message mock-${type}`;
    item.textContent = message;
    messages.prepend(item);
  };
  window.UI = { SuccessMessage: show('success'), ErrorMessage: show('error') };
}

export function mountSupportDistanceMock(window, { fixtureHtml }) {
  if (!isTestHost(window.location)) throw new Error('The support distance mock runs only on localhost or the published test site.');
  const document = window.document;
  const root = document.getElementById('mock-page');
  const messages = document.getElementById('mock-messages');
  const state = loadState(window);
  const coordinates = parseCoordinates(state.coord) ?? SAMPLE_VILLAGE;
  const village = state.coord ? { ...SAMPLE_VILLAGE, x: coordinates.x, y: coordinates.y, coord: coordinates.coord } : SAMPLE_VILLAGE;
  installGameGlobals(window, messages, village);

  root.innerHTML = `
    <section class="mock-tools">
      <h2>Rally point: Troops</h2>
      <p>${state.tableHtml ? 'Showing your pasted Defenses table.' : 'Showing a saved Defenses table (25 supporting villages).'} <strong>Run Support Distance</strong> stands in for your quickbar link.</p>
      <p><button type="button" class="mock-run" id="mock-run">Run Support Distance</button> <button type="button" id="mock-reset">Reset mock</button></p>
      <details>
        <summary>Try your own table</summary>
        <p>On the rally point Troops tab in the game, run <code>copy(document.querySelector('#units_home').closest('form').outerHTML)</code> in the browser console, paste the result below, enter that village's coordinates and choose <strong>Use pasted table</strong>.</p>
        <textarea id="mock-table-html" rows="4" placeholder="Paste table HTML here"></textarea>
        <p>
          <label>Current village <input id="mock-coord" value="${escapeHtml(village.coord)}" size="9"></label>
          <button type="button" id="mock-use-table">Use pasted table</button>
          <button type="button" id="mock-sample-table"${state.tableHtml ? '' : ' disabled'}>Back to saved table</button>
        </p>
      </details>
    </section>
    <section class="mock-game" id="mock-content">${state.tableHtml ?? fixtureHtml}</section>
  `;

  document.getElementById('mock-use-table').addEventListener('click', () => {
    const html = document.getElementById('mock-table-html').value.trim();
    const coord = parseCoordinates(document.getElementById('mock-coord').value);
    if (!html) return window.UI.ErrorMessage('Paste the table HTML first.');
    if (!coord) return window.UI.ErrorMessage('Enter the current village coordinates, for example 500|500.');
    saveState(window, { tableHtml: html, coord: coord.coord });
    window.location.reload();
  });
  document.getElementById('mock-sample-table').addEventListener('click', () => {
    saveState(window, { tableHtml: null, coord: null });
    window.location.reload();
  });
  document.getElementById('mock-reset').addEventListener('click', () => {
    if (!window.confirm('Delete the mock limits and pasted table?')) return;
    resetMock(window);
    window.location.reload();
  });

  const store = createSettingsStore(window.localStorage, MOCK_WORLD);
  // The real script also checks the screen first; the mock page is not game.php, so it skips that.
  const run = () => {
    try {
      return mountSupportPanel(document, { rows: readSupportRows(document, village), origin: village, store });
    } catch (error) {
      window.UI.ErrorMessage(`Support Distance: ${error.message}`);
      return null;
    }
  };
  document.getElementById('mock-run').addEventListener('click', run);
  return { run, village };
}
