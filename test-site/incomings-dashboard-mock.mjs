// Mock of the incoming overview Incomings Dashboard runs on. Nothing here talks to Tribal Wars: the table is
// a saved page (or one you paste), and renames go to a fake transport that answers like the game (the real
// response is unverified). By default four rows become a noble train, and a few are tagged as if the player
// had tagged them earlier.
import { escapeHtml } from '../src/shared/tribal-wars-ui.mjs';
import { mountDashboard } from '../src/scripts/incomings-dashboard/dashboard-ui.mjs';
import { isTestHost } from './test-host.mjs';
import { addExampleNobleTrain, addExampleTags } from './incomings-examples.mjs';

export const MOCK_WORLD = 'mock-world';
export const MOCK_VILLAGE = '1814';
// The mock player's night bonus, as read from the settings page. 22:00–06:00 runs past midnight and catches
// some of the saved attacks (none land between 00:00 and 08:00).
export const MOCK_NIGHT_BONUS = { active: true, startHour: 22, endHour: 6, source: 'player' };
const STATE_KEY = 'incomings-dashboard-mock:v1';
const COPY_COMMAND = "copy(document.querySelector('#incomings_form').outerHTML)";

function loadState(window) {
  try {
    const state = JSON.parse(window.localStorage.getItem(STATE_KEY) ?? 'null');
    if (state && typeof state === 'object') return state;
  } catch {
    // start fresh
  }
  return {};
}

export function resetMock(window) {
  window.localStorage.removeItem(STATE_KEY);
  for (const key of Object.keys({ ...window.localStorage })) if (key.startsWith(`incomings-dashboard:v1:${MOCK_WORLD}`)) window.localStorage.removeItem(key);
}

// Stands in for game_data, csrf_token and the game's UI.SuccessMessage / UI.ErrorMessage.
function installGameGlobals(window, messages) {
  window.game_data = { world: MOCK_WORLD, screen: 'overview_villages', mode: 'incomings', village: { id: Number(MOCK_VILLAGE), name: 'Home', x: 500, y: 500 } };
  window.csrf_token = 'mock-token';
  const show = (type) => (message) => {
    const item = window.document.createElement('li');
    item.className = `mock-message mock-${type}`;
    item.textContent = message;
    messages.prepend(item);
  };
  window.UI = { SuccessMessage: show('success'), ErrorMessage: show('error') };
}

// A fake game transport: records each rename and answers with JSON after a short pause.
export function createMockTransport({ delayMs = 150, setTimeout = globalThis.setTimeout } = {}) {
  const requests = [];
  const send = (url, options) => {
    requests.push({ url, body: options.body.toString() });
    return new Promise((resolve) => setTimeout(() => resolve({ ok: true, status: 200, json: async () => ({ response: { text: new URLSearchParams(options.body).get('text') } }) }), delayMs));
  };
  return { send, requests };
}

export function mountIncomingsDashboardMock(window, { fixture, transport = createMockTransport({ setTimeout: window.setTimeout.bind(window) }) }) {
  if (!isTestHost(window.location)) throw new Error('The incomings dashboard mock runs only on localhost or the published test site.');
  const document = window.document;
  const root = document.getElementById('mock-page');
  installGameGlobals(window, document.getElementById('mock-messages'));
  const state = loadState(window);
  const examples = !state.tableHtml && state.examples !== false;

  root.innerHTML = `
    <section class="mock-tools">
      <h2>Overviews: Incoming</h2>
      <p>${state.tableHtml ? 'Showing your pasted table.' : 'Showing a saved incoming overview (103 attacks).'} <strong>Run Incomings Dashboard</strong> stands in for your quickbar link. Your mock night bonus is 22:00–06:00. Renames go to a fake game: <span id="mock-requests">0 requests sent</span>.</p>
      <p><button type="button" class="mock-run" id="mock-run">Run Incomings Dashboard</button> <button type="button" id="mock-reset">Reset mock</button></p>
      <p><label><input type="checkbox" id="mock-examples"${examples ? ' checked' : ''}${state.tableHtml ? ' disabled' : ''}> Add example attacks</label>
        (a four-noble train in rows 11–14, and a few attacks tagged earlier: [SNIPE] on rows 11–12, [DODGE] on row 8, [SUPPORT] on row 21; only these are coloured)</p>
      <details>
        <summary>Try your own table</summary>
        <p>On Overviews, Incoming in the game, run <code>${escapeHtml(COPY_COMMAND)}</code> in the browser console, paste the result below and choose <strong>Use pasted table</strong>.</p>
        <textarea id="mock-table-html" rows="4" placeholder="Paste table HTML here"></textarea>
        <p>
          <button type="button" id="mock-use-table">Use pasted table</button>
          <button type="button" id="mock-sample-table"${state.tableHtml ? '' : ' disabled'}>Back to saved table</button>
        </p>
      </details>
    </section>
    <section class="mock-game" id="mock-content">${state.tableHtml ?? fixture}</section>
  `;
  if (examples) {
    addExampleNobleTrain(document);
    addExampleTags(document);
  }

  const update = (changes) => {
    window.localStorage.setItem(STATE_KEY, JSON.stringify({ ...loadState(window), ...changes }));
    window.location.reload();
  };
  document.getElementById('mock-examples').addEventListener('change', (event) => update({ examples: event.target.checked }));
  document.getElementById('mock-use-table').addEventListener('click', () => {
    const html = document.getElementById('mock-table-html').value.trim();
    if (!html) return window.UI.ErrorMessage('Paste the table HTML first.');
    return update({ tableHtml: html });
  });
  document.getElementById('mock-sample-table').addEventListener('click', () => update({ tableHtml: null }));
  document.getElementById('mock-reset').addEventListener('click', () => {
    if (!window.confirm('Delete the pasted table, mock options and dashboard settings?')) return;
    resetMock(window);
    window.location.reload();
  });

  const send = async (url, options) => {
    const response = await transport.send(url, options);
    document.getElementById('mock-requests').textContent = `${transport.requests.length} request${transport.requests.length === 1 ? '' : 's'} sent, last: ${transport.requests.at(-1).body.replace(/&h=.*/, '')}`;
    return response;
  };

  // The real script checks the game URL; the mock page is not game.php, so it mounts the dashboard directly.
  const run = () => {
    try {
      return mountDashboard({ window, storage: window.localStorage, send, getToken: () => window.csrf_token, villageId: MOCK_VILLAGE, world: MOCK_WORLD, loadNightBonus: async () => MOCK_NIGHT_BONUS });
    } catch (error) {
      window.UI.ErrorMessage(`Incomings Dashboard: ${error.message}`);
      return null;
    }
  };
  document.getElementById('mock-run').addEventListener('click', run);
  return { run, examples, transport };
}
