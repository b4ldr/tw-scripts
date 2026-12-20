// Mock of the two pages Support Distance runs on: the rally point Troops tab and the support overview.
// Nothing here talks to Tribal Wars: the tables come from saved pages (or ones you paste), and colour
// settings are saved in this browser's localStorage under a mock world name.
import { parseCoordinates } from '../src/shared/coordinates.mjs';
import { escapeHtml } from '../src/shared/tribal-wars-ui.mjs';
import { createSettingsStore } from '../src/scripts/support-distance/settings.mjs';
import { colourSupportPage } from '../src/scripts/support-distance/support-distance.mjs';
import { isTestHost } from './test-host.mjs';

export const MOCK_WORLD = 'mock-world';
const STATE_KEY = 'support-distance-mock:v2';

// The villages the sample pages were saved from.
export const SAMPLE_VILLAGES = {
  place: { id: 22456, name: '0398 Masada', x: 352, y: 473, coord: '352|473' },
  overview: { id: 23153, name: '0399 Alamut', x: 351, y: 474, coord: '351|474' },
};

const PAGES = {
  place: {
    label: 'Rally point',
    title: 'Rally point: Troops',
    sample: 'a saved Defenses table (25 supporting villages)',
    copy: "copy(document.querySelector('#units_home').closest('form').outerHTML)",
    where: 'the rally point Troops tab',
    game: { screen: 'place', mode: 'units' },
  },
  overview: {
    label: 'Support overview',
    title: 'Overviews: Troops, Support',
    sample: 'a saved support overview (7 of your villages, 60 supports)',
    copy: "copy(document.querySelector('#units_table').closest('form').outerHTML)",
    where: 'Overviews, Troops, Support',
    game: { screen: 'overview_villages', mode: 'units' },
  },
};

function loadState(window) {
  try {
    const state = JSON.parse(window.localStorage.getItem(STATE_KEY) ?? 'null');
    if (state && typeof state === 'object') return state;
  } catch {
    // start fresh
  }
  return {};
}

function saveState(window, state) {
  window.localStorage.setItem(STATE_KEY, JSON.stringify(state));
}

export function resetMock(window) {
  const prefix = `support-distance:v1:${MOCK_WORLD}:`;
  for (const key of Object.keys(window.localStorage)) if (key.startsWith(prefix)) window.localStorage.removeItem(key);
  window.localStorage.removeItem(STATE_KEY);
}

function pageUrl(window, page) {
  const url = new URL(window.location.href);
  url.search = '';
  url.searchParams.set('page', page);
  return url.href;
}

// Stands in for game_data and the game's UI.SuccessMessage / UI.ErrorMessage.
function installGameGlobals(window, messages, page, village) {
  window.game_data = { world: MOCK_WORLD, ...PAGES[page].game, village: { ...village } };
  const show = (type) => (message) => {
    const item = window.document.createElement('li');
    item.className = `mock-message mock-${type}`;
    item.textContent = message;
    messages.prepend(item);
  };
  window.UI = { SuccessMessage: show('success'), ErrorMessage: show('error') };
}

// `fixtures` holds the saved HTML for each page: { place, overview }.
export function mountSupportDistanceMock(window, { fixtures }) {
  if (!isTestHost(window.location)) throw new Error('The support distance mock runs only on localhost or the published test site.');
  const document = window.document;
  const root = document.getElementById('mock-page');
  const messages = document.getElementById('mock-messages');
  const nav = document.getElementById('mock-nav');
  const requested = new URLSearchParams(window.location.search).get('page');
  const page = requested in PAGES ? requested : 'place';
  const info = PAGES[page];
  const state = loadState(window);
  const pasted = state[page] ?? {};
  const coordinates = page === 'place' ? parseCoordinates(pasted.coord) : null;
  const village = coordinates ? { ...SAMPLE_VILLAGES.place, x: coordinates.x, y: coordinates.y, coord: coordinates.coord } : SAMPLE_VILLAGES[page];
  installGameGlobals(window, messages, page, village);

  if (nav) nav.innerHTML = Object.entries(PAGES).map(([id, { label }]) => `<a href="${escapeHtml(pageUrl(window, id))}"${id === page ? ' aria-current="page"' : ''}>${escapeHtml(label)}</a>`).join('');
  const coordField = page === 'place' ? `<label>Current village <input id="mock-coord" value="${escapeHtml(village.coord)}" size="9"></label>` : '';
  root.innerHTML = `
    <section class="mock-tools">
      <h2>${escapeHtml(info.title)}</h2>
      <p>${pasted.tableHtml ? 'Showing your pasted table.' : `Showing ${escapeHtml(info.sample)}.`} <strong>Run Support Distance</strong> stands in for your quickbar link.</p>
      <p><button type="button" class="mock-run" id="mock-run">Run Support Distance</button> <button type="button" id="mock-reset">Reset mock</button></p>
      <details>
        <summary>Try your own table</summary>
        <p>On ${escapeHtml(info.where)} in the game, run <code>${escapeHtml(info.copy)}</code> in the browser console, paste the result below${page === 'place' ? ', enter that village\'s coordinates' : ''} and choose <strong>Use pasted table</strong>.</p>
        <textarea id="mock-table-html" rows="4" placeholder="Paste table HTML here"></textarea>
        <p>
          ${coordField}
          <button type="button" id="mock-use-table">Use pasted table</button>
          <button type="button" id="mock-sample-table"${pasted.tableHtml ? '' : ' disabled'}>Back to saved table</button>
        </p>
      </details>
    </section>
    <section class="mock-game" id="mock-content">${pasted.tableHtml ?? fixtures[page]}</section>
  `;

  const savePasted = (value) => {
    saveState(window, { ...loadState(window), [page]: value });
    window.location.reload();
  };
  document.getElementById('mock-use-table').addEventListener('click', () => {
    const html = document.getElementById('mock-table-html').value.trim();
    if (!html) return window.UI.ErrorMessage('Paste the table HTML first.');
    if (page !== 'place') return savePasted({ tableHtml: html });
    const coord = parseCoordinates(document.getElementById('mock-coord').value);
    if (!coord) return window.UI.ErrorMessage('Enter the current village coordinates, for example 500|500.');
    return savePasted({ tableHtml: html, coord: coord.coord });
  });
  document.getElementById('mock-sample-table').addEventListener('click', () => savePasted(null));
  document.getElementById('mock-reset').addEventListener('click', () => {
    if (!window.confirm('Delete the mock settings and pasted tables?')) return;
    resetMock(window);
    window.location.reload();
  });

  const store = createSettingsStore(window.localStorage, MOCK_WORLD);
  // The real script picks the page from the game URL; the mock page is not game.php, so it says which.
  const run = () => {
    try {
      return colourSupportPage(document, { page, origin: village, store });
    } catch (error) {
      window.UI.ErrorMessage(`Support Distance: ${error.message}`);
      return null;
    }
  };
  document.getElementById('mock-run').addEventListener('click', run);
  return { run, page, village };
}
