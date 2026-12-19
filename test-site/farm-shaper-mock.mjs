// Mock of the three game pages the farm shaper runs on. Nothing here talks to Tribal Wars:
// world settings are fixed below, plans live in this browser's localStorage under a mock world name,
// and "sending" an attack only records it on the page.
import { parseReport } from '../src/shared/report.mjs';
import { escapeHtml } from '../src/shared/tribal-wars-ui.mjs';
import { buildingName } from '../src/shared/buildings.mjs';
import { createPlanStore } from '../src/scripts/farm-shaper/plan-store.mjs';
import { mountReportUI } from '../src/scripts/farm-shaper/report-ui.mjs';
import { applyAttackTab, applyTabTarget, mountRallyUI } from '../src/scripts/farm-shaper/rally-ui.mjs';
import { formatUnits } from '../src/scripts/farm-shaper/styles.mjs';
import { isTestHost } from './test-host.mjs';

export const MOCK_WORLD = 'mock-world';
const STATE_KEY = 'farm-shaper-mock:v1';
// The attack being confirmed belongs to one tab, so it lives in sessionStorage (per tab).
const DRAFT_KEY = 'farm-shaper-mock:draft';
const UNITS = ['spear', 'sword', 'axe', 'archer', 'spy', 'light', 'marcher', 'heavy', 'ram', 'catapult', 'knight', 'snob'];
const SPEEDS = { spear: 18, sword: 22, axe: 18, archer: 18, spy: 9, light: 10, marcher: 10, heavy: 11, ram: 30, catapult: 30, knight: 10, snob: 35 };
const CATAPULT_TARGETS = ['main', 'barracks', 'stable', 'garage', 'watchtower', 'snob', 'smith', 'place', 'statue', 'market', 'wood', 'stone', 'iron', 'farm', 'storage', 'wall'];

export const MOCK_WORLD_DATA = {
  config: { speed: 1, unit_speed: 1, game: { church: 0, tech: 2 } },
  units: Object.fromEntries(UNITS.map((unit) => [unit, { speed: SPEEDS[unit] }])),
  buildings: { main: { min_level: 1 }, farm: { min_level: 1 }, storage: { min_level: 1 } },
};
export const MOCK_VILLAGE = { id: 1001, name: 'Home', x: 500, y: 500, coord: '500|500' };
const DEFAULT_TROOPS = { spear: 100, sword: 0, axe: 500, archer: 0, spy: 20, light: 300, marcher: 0, heavy: 0, ram: 50, catapult: 60, knight: 1, snob: 0 };

function loadState(window) {
  try {
    const state = JSON.parse(window.localStorage.getItem(STATE_KEY) ?? 'null');
    if (state && typeof state === 'object') return { troops: { ...DEFAULT_TROOPS, ...state.troops }, reportHtml: state.reportHtml ?? null, sent: Array.isArray(state.sent) ? state.sent : [], confirmPopup: state.confirmPopup === true };
  } catch {
    // start fresh
  }
  return { troops: { ...DEFAULT_TROOPS }, reportHtml: null, sent: [], confirmPopup: false };
}

function saveState(window, state) {
  window.localStorage.setItem(STATE_KEY, JSON.stringify(state));
}

function loadDraft(window) {
  try { return JSON.parse(window.sessionStorage.getItem(DRAFT_KEY) ?? 'null'); } catch { return null; }
}

function saveDraft(window, draft) {
  if (draft) window.sessionStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
  else window.sessionStorage.removeItem(DRAFT_KEY);
}

export function resetMock(window) {
  const prefix = `farm-shaper:v1:${MOCK_WORLD}:`;
  for (const key of Object.keys(window.localStorage)) if (key.startsWith(prefix)) window.localStorage.removeItem(key);
  window.localStorage.removeItem(STATE_KEY);
  window.sessionStorage.removeItem(DRAFT_KEY);
}

function pageUrl(window, page, parameters = {}) {
  const url = new URL(window.location.href);
  url.search = '';
  url.searchParams.set('page', page);
  for (const [key, value] of Object.entries(parameters)) url.searchParams.set(key, value);
  return url.href;
}

// Stands in for the game's UI.SuccessMessage / UI.ErrorMessage.
function installGameGlobals(window, messages) {
  window.game_data = { world: MOCK_WORLD, village: { ...MOCK_VILLAGE } };
  const show = (type) => (message) => {
    const item = window.document.createElement('li');
    item.className = `mock-message mock-${type}`;
    item.textContent = message;
    messages.prepend(item);
  };
  window.UI = { SuccessMessage: show('success'), ErrorMessage: show('error') };
}

function runScript(window, action) {
  try {
    return action();
  } catch (error) {
    window.UI.ErrorMessage(`Farm Shaper: ${error.message}`);
    return null;
  }
}

function renderReportPage(window, root, state, { fixtureHtml, store }) {
  root.innerHTML = `
    <section class="mock-tools">
      <h2>Scout report</h2>
      <p>${state.reportHtml ? 'Showing your pasted report.' : 'Showing the sample report.'} To try a real one, run <code>copy(document.querySelector('#content_value').outerHTML)</code> in the browser console on a report in the game, paste it below and choose <strong>Use pasted report</strong>.</p>
      <textarea id="mock-report-html" rows="4" placeholder="Paste report HTML here"></textarea>
      <p>
        <button type="button" id="mock-use-report">Use pasted report</button>
        <button type="button" id="mock-sample-report"${state.reportHtml ? '' : ' disabled'}>Back to sample report</button>
        <button type="button" class="mock-run" id="mock-run">Run Farm Shaper</button>
      </p>
      <details><summary>What the parser read from this report</summary><pre id="mock-parsed"></pre></details>
    </section>
    <section class="mock-game" id="mock-report">${state.reportHtml ?? fixtureHtml}</section>
  `;
  const report = parseReport(window.document.getElementById('mock-report'));
  report.id = report.id ?? 'sample';
  window.document.getElementById('mock-parsed').textContent = JSON.stringify(report, null, 2);
  window.document.getElementById('mock-use-report').addEventListener('click', () => {
    const html = window.document.getElementById('mock-report-html').value.trim();
    if (!html) return window.UI.ErrorMessage('Paste the report HTML first.');
    saveState(window, { ...state, reportHtml: html });
    window.location.reload();
  });
  window.document.getElementById('mock-sample-report').addEventListener('click', () => {
    saveState(window, { ...state, reportHtml: null });
    window.location.reload();
  });
  const run = () => runScript(window, () => mountReportUI(window.document, {
    report,
    world: MOCK_WORLD_DATA,
    store,
    currentVillage: MOCK_VILLAGE,
    getRallyPointUrl: (targetId) => pageUrl(window, 'place', { target: targetId }),
    navigate: (url) => window.location.assign(url),
  }));
  window.document.getElementById('mock-run').addEventListener('click', run);
  return { run, report };
}

function renderPlacePage(window, root, state, { store }) {
  const targetId = new URLSearchParams(window.location.search).get('target') ?? '';
  const plan = targetId ? store.getPlan(targetId) : null;
  root.innerHTML = `
    <section class="mock-tools">
      <h2>Rally point</h2>
      <p>${window.name ? `This tab holds one attack (<code>${escapeHtml(window.name)}</code>). Press <strong>Enter</strong> to confirm, then <strong>Enter</strong> again to send.` : '<strong>Run Farm Shaper</strong> stands in for your quickbar link. Its buttons open each attack in its own tab, so allow pop-ups for this site. Troops at home can be edited to test shortages.'}</p>
      <p><label><input type="checkbox" id="mock-confirm-popup"${state.confirmPopup ? ' checked' : ''}> Show the confirmation as a popup on this page, instead of a separate page</label></p>
      <p><button type="button" class="mock-run" id="mock-run">Run Farm Shaper</button></p>
    </section>
    <section class="mock-game">
      <form id="command-data-form">
        <div id="place_target"><label>Target <input class="target-input-field" name="input" value="${escapeHtml(plan?.target?.coord ?? '')}"></label></div>
        <table class="mock-units"><thead><tr><th>Unit</th><th>Send</th><th>At home</th></tr></thead><tbody>
          ${UNITS.map((unit) => `<tr><td>${unit}</td><td><input id="unit_input_${unit}" name="${unit}" size="5"></td><td><a id="units_entry_all_${unit}">(${state.troops[unit] ?? 0})</a> <input type="number" min="0" data-troops="${unit}" value="${state.troops[unit] ?? 0}" aria-label="${unit} at home"></td></tr>`).join('')}
        </tbody></table>
        <button type="submit" id="mock-attack">Attack</button>
      </form>
    </section>
    ${renderSent(state)}
  `;
  for (const input of root.querySelectorAll('[data-troops]')) {
    input.addEventListener('change', () => {
      const unit = input.getAttribute('data-troops');
      state.troops[unit] = Math.max(0, Number(input.value) || 0);
      window.document.getElementById(`units_entry_all_${unit}`).textContent = `(${state.troops[unit]})`;
      saveState(window, state);
    });
  }
  window.document.getElementById('mock-confirm-popup').addEventListener('change', (event) => {
    saveState(window, { ...loadState(window), confirmPopup: event.target.checked });
  });
  window.document.getElementById('command-data-form').addEventListener('submit', (event) => {
    event.preventDefault();
    const units = Object.fromEntries(UNITS.map((unit) => [unit, Number(window.document.getElementById(`unit_input_${unit}`).value) || 0]).filter(([, count]) => count > 0));
    if (Object.keys(units).length === 0) return window.UI.ErrorMessage('No units entered.');
    const short = Object.entries(units).filter(([unit, count]) => count > (state.troops[unit] ?? 0));
    if (short.length) return window.UI.ErrorMessage(`Not enough units: ${short.map(([unit]) => unit).join(', ')}.`);
    const draft = { targetId, coord: window.document.querySelector('.target-input-field').value, units };
    saveDraft(window, draft);
    if (!loadState(window).confirmPopup) return window.location.assign(pageUrl(window, 'confirm'));
    // Popup confirmation: shown on this page, so the page (document) stays the same.
    window.document.getElementById('mock-confirm-popup-box')?.remove();
    const popup = window.document.createElement('section');
    popup.id = 'mock-confirm-popup-box';
    popup.className = 'mock-game mock-popup';
    popup.innerHTML = `<h3>Confirm attack</h3>${confirmationForm(draft, store)}`;
    root.prepend(popup);
    wireConfirmation(window, popup, draft, { onBack: () => popup.remove() });
  });
  // In a tab opened by the dialog, the script fills that tab's attack; elsewhere it opens the dialog.
  const run = () => runScript(window, () => applyAttackTab(window.document, { store }) ?? mountRallyUI(window.document, { store, getRallyPointUrl: (id) => pageUrl(window, 'place', { target: id }) }));
  window.document.getElementById('mock-run').addEventListener('click', run);
  return { run };
}

function confirmationForm(draft, store) {
  const plan = draft.targetId ? store.getPlan(draft.targetId) : store.findPlanByCoordinates(draft.coord);
  return `
    <form class="mock-confirm-form">
      <p>Target: <span class="village_anchor" data-id="${escapeHtml(draft.targetId || plan?.target?.id || '')}"><a>${escapeHtml(plan?.target?.name ?? 'Village')} (${escapeHtml(draft.coord)})</a></span></p>
      <p>Units: ${escapeHtml(formatUnits(draft.units))}</p>
      <label>Catapult target <select name="building">${CATAPULT_TARGETS.map((id) => `<option value="${id}">${escapeHtml(buildingName(id))}</option>`).join('')}</select></label>
      <p><label><input type="checkbox" class="mock-wrong-target"> Simulate a different target village</label></p>
      <p><button type="submit" id="troop_confirm_submit">Send attack</button> <button type="button" class="mock-back">Back</button></p>
    </form>`;
}

// Sending records the attack, takes the troops off what is at home and reloads the rally point.
function wireConfirmation(window, container, draft, { onBack }) {
  const anchor = container.querySelector('.village_anchor');
  const targetId = anchor.getAttribute('data-id');
  container.querySelector('.mock-wrong-target').addEventListener('change', (event) => anchor.setAttribute('data-id', event.target.checked ? '999999' : targetId));
  container.querySelector('.mock-back').addEventListener('click', onBack);
  container.querySelector('form').addEventListener('submit', (event) => {
    event.preventDefault();
    const building = container.querySelector('select[name="building"]').value;
    // Other attack tabs may have sent attacks since this page loaded: read the latest state first.
    const latest = loadState(window);
    for (const [unit, count] of Object.entries(draft.units)) latest.troops[unit] -= count;
    latest.sent.push({ coord: draft.coord, units: draft.units, building: draft.units.catapult ? building : null });
    saveState(window, latest);
    saveDraft(window, null);
    window.location.assign(pageUrl(window, 'place', { target: draft.targetId }));
  });
}

function renderConfirmPage(window, root, state, { store }) {
  const draft = loadDraft(window);
  if (!draft) {
    root.innerHTML = '<section class="mock-tools"><h2>Confirm attack</h2><p>No attack is being prepared. Go back to the rally point.</p></section>';
    return { run: () => null };
  }
  root.innerHTML = `
    <section class="mock-tools">
      <h2>Confirm attack</h2>
      <p>In a tab opened by Farm Shaper the catapult target is selected for you; otherwise <strong>Run Farm Shaper</strong> in that tab.</p>
      <p><button type="button" class="mock-run" id="mock-run">Run Farm Shaper</button></p>
    </section>
    <section class="mock-game" id="mock-confirm">${confirmationForm(draft, store)}</section>
  `;
  wireConfirmation(window, root.querySelector('#mock-confirm'), draft, { onBack: () => window.location.assign(pageUrl(window, 'place', { target: draft.targetId })) });
  const run = () => runScript(window, () => applyTabTarget(window.document, { store }));
  window.document.getElementById('mock-run').addEventListener('click', run);
  return { run };
}

function renderSent(state) {
  if (state.sent.length === 0) return '';
  return `<section class="mock-tools"><h3>Simulated attacks sent</h3><ol>${state.sent.map((attack) => `<li>${escapeHtml(attack.coord)}: ${escapeHtml(formatUnits(attack.units))}${attack.building ? ` → ${escapeHtml(buildingName(attack.building))}` : ''}</li>`).join('')}</ol></section>`;
}

export function mountFarmShaperMock(window, { fixtureHtml }) {
  if (!isTestHost(window.location)) throw new Error('The farm shaper mock runs only on localhost or the published test site.');
  const document = window.document;
  const nav = document.getElementById('mock-nav');
  const messages = document.getElementById('mock-messages');
  const root = document.getElementById('mock-page');
  installGameGlobals(window, messages);
  const store = createPlanStore(window.localStorage, MOCK_WORLD);
  const state = loadState(window);
  const page = new URLSearchParams(window.location.search).get('page') ?? 'report';
  const lastTarget = loadDraft(window)?.targetId ?? parseReport(new window.DOMParser().parseFromString(state.reportHtml ?? fixtureHtml, 'text/html')).defender?.id ?? '';
  nav.innerHTML = `
    <a href="${pageUrl(window, 'report')}"${page === 'report' ? ' aria-current="page"' : ''}>Scout report</a>
    <a href="${pageUrl(window, 'place', { target: lastTarget })}"${page === 'place' ? ' aria-current="page"' : ''}>Rally point</a>
    <a href="${pageUrl(window, 'confirm')}"${page === 'confirm' ? ' aria-current="page"' : ''}>Confirm</a>
    <button type="button" id="mock-reset">Reset mock</button>
  `;
  document.getElementById('mock-reset').addEventListener('click', () => {
    if (!window.confirm('Delete the mock plans, troops, sent attacks and pasted report?')) return;
    resetMock(window);
    window.location.assign(pageUrl(window, 'report'));
  });
  if (page === 'place') return renderPlacePage(window, root, state, { store });
  if (page === 'confirm') return renderConfirmPage(window, root, state, { store });
  return renderReportPage(window, root, state, { fixtureHtml, store });
}
