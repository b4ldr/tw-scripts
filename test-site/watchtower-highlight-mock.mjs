// Mock of the incoming overview Watchtower Highlight runs on. Nothing here talks to Tribal Wars: the
// table comes from a saved page (or one you paste). The saved page has only small attacks and attacks the
// watchtower has not seen yet, so by default a few rows are turned into medium and large attacks, one with
// a nobleman, to show every colour.
import { escapeHtml } from '../src/shared/tribal-wars-ui.mjs';
import { highlightIncomings } from '../src/scripts/watchtower-highlight/watchtower-highlight.mjs';
import { isTestHost } from './test-host.mjs';

export const MOCK_WORLD = 'mock-world';
const STATE_KEY = 'watchtower-highlight-mock:v1';
const COPY_COMMAND = "copy(document.querySelector('#incomings_form').outerHTML)";

// Positions among the command rows (0-based) changed by the example option.
export const EXAMPLE_ROWS = { medium: [4, 5, 6], large: [7, 8, 9], noble: 8 };
const EXAMPLE_TITLES = { medium: 'Medium attack (1000-5000 troops)', large: 'Large attack (5000+ troops)' };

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
  window.localStorage.removeItem(STATE_KEY);
}

function commandIcon(document, image, name, title) {
  const span = document.createElement('span');
  span.className = 'tooltip';
  span.title = title;
  const icon = document.createElement('img');
  icon.src = image.src.replace(/\/command\/[a-z_]+\./, `/command/${name}.`);
  icon.alt = '';
  span.append(icon);
  return span;
}

// Swaps the command icon of a few rows for a watchtower size icon, as the game shows once a watchtower has seen them.
export function addExampleSizes(document) {
  const rows = [...document.querySelectorAll('#incomings_table tr')].filter((row) => row.querySelector('.quickedit[data-id]'));
  for (const size of ['medium', 'large']) {
    for (const index of EXAMPLE_ROWS[size]) {
      const container = rows[index]?.querySelector('.icon-container');
      const image = container?.querySelector('img[src*="/command/"]');
      if (!image) continue;
      container.replaceChildren(commandIcon(document, image, `attack_${size}`, EXAMPLE_TITLES[size]));
      if (index === EXAMPLE_ROWS.noble) container.append(commandIcon(document, image, 'snob', 'Contains Nobleman'));
    }
  }
}

// Stands in for game_data and the game's UI.SuccessMessage / UI.ErrorMessage.
function installGameGlobals(window, messages) {
  window.game_data = { world: MOCK_WORLD, screen: 'overview_villages', mode: 'incomings' };
  const show = (type) => (message) => {
    const item = window.document.createElement('li');
    item.className = `mock-message mock-${type}`;
    item.textContent = message;
    messages.prepend(item);
  };
  window.UI = { SuccessMessage: show('success'), ErrorMessage: show('error') };
}

export function mountWatchtowerHighlightMock(window, { fixture }) {
  if (!isTestHost(window.location)) throw new Error('The watchtower highlight mock runs only on localhost or the published test site.');
  const document = window.document;
  const root = document.getElementById('mock-page');
  installGameGlobals(window, document.getElementById('mock-messages'));
  const state = loadState(window);
  const examples = !state.tableHtml && state.examples !== false;

  root.innerHTML = `
    <section class="mock-tools">
      <h2>Overviews: Incoming</h2>
      <p>${state.tableHtml ? 'Showing your pasted table.' : 'Showing a saved incoming overview (103 attacks).'} <strong>Run Watchtower Highlight</strong> stands in for your quickbar link.</p>
      <p><button type="button" class="mock-run" id="mock-run">Run Watchtower Highlight</button> <button type="button" id="mock-reset">Reset mock</button></p>
      <p><label><input type="checkbox" id="mock-examples"${examples ? ' checked' : ''}${state.tableHtml ? ' disabled' : ''}> Add example medium and large attacks</label>
        (the saved page has only small attacks and attacks not seen yet; this changes rows 5–10, and gives row 9 a nobleman)</p>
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
  if (examples) addExampleSizes(document);

  const update = (changes) => {
    saveState(window, { ...loadState(window), ...changes });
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
    if (!window.confirm('Delete the pasted table and mock options?')) return;
    resetMock(window);
    window.location.reload();
  });

  // The real script checks the game URL; the mock page is not game.php, so it calls the highlighting directly.
  const run = () => {
    try {
      return highlightIncomings(document);
    } catch (error) {
      window.UI.ErrorMessage(`Watchtower Highlight: ${error.message}`);
      return null;
    }
  };
  document.getElementById('mock-run').addEventListener('click', run);
  return { run, examples };
}
