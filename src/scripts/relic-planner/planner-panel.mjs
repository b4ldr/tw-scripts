import { createJsonStore } from '../../shared/json-store.mjs';
import { escapeHtml, notifyTribalWarsUI } from '../../shared/tribal-wars-ui.mjs';
import { RELIC_GOALS, resolveGoal } from './goals.mjs';
import { STRATEGIES } from './placement.mjs';
import { SCORINGS } from './scoring.mjs';

export const PANEL_ID = 'relic-planner';
const STYLE_ID = 'relic-planner-style';
export const MODES = [
  { id: 'all', label: 'All villages' },
  { id: 'group', label: 'Active group' },
  { id: 'coordinates', label: 'Coordinates' },
];

export const DEFAULT_SETTINGS = { goal: 'attack', mode: 'all', strategy: 'total', scoring: 'balanced', keepEquipped: false, debug: false, coordinates: '', goals: {} };

const STYLES = `
  #${PANEL_ID} { margin: 8px 0; padding: 8px 12px; border: 1px solid #9d8b69; background: #f4e4bc; color: #281e14; }
  #${PANEL_ID} h3 { margin: 0 0 6px; }
  #${PANEL_ID} .rp-controls { display: flex; flex-wrap: wrap; gap: 6px 14px; align-items: center; }
  #${PANEL_ID} .rp-priority { margin: 6px 0; padding-left: 22px; }
  #${PANEL_ID} .rp-priority li { margin: 2px 0; }
  #${PANEL_ID} .rp-priority button { padding: 0 5px; }
  #${PANEL_ID} .rp-priority input[type=number] { width: 4em; }
  #${PANEL_ID} textarea { width: 100%; box-sizing: border-box; min-height: 4em; }
  #${PANEL_ID} .rp-warnings { color: #8d2418; }
  #${PANEL_ID} .rp-note { font-size: 90%; color: #6b5a3a; }
  #${PANEL_ID}:not(.rp-debug) .rp-detail, #${PANEL_ID}.rp-debug .rp-simple { display: none; }
  #${PANEL_ID} table.rp-compare td { text-align: right; }
  #${PANEL_ID} table.rp-compare td:first-child { text-align: left; }
  #${PANEL_ID} table.rp-plan td, #${PANEL_ID} table.rp-villages td { vertical-align: top; }
`;

function writeStyles(document) {
  if (document.getElementById(STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = STYLES;
  (document.head ?? document.body).append(style);
}

const option = (value, label, selected) => `<option value="${escapeHtml(value)}"${selected ? ' selected' : ''}>${escapeHtml(label)}</option>`;

export function createSettingsStore(storage, world) {
  const store = createJsonStore(storage, 'relic-planner');
  const key = `settings:${world}`;
  return {
    load() {
      const saved = store.get(key, {});
      return { ...DEFAULT_SETTINGS, ...(saved && typeof saved === 'object' ? saved : {}), goals: { ...(saved?.goals ?? {}) } };
    },
    save(settings) {
      return store.set(key, settings);
    },
  };
}

// The shared controls: Goal, Villages (mode), Strategy, Scoring, Keep equipped relics, the goal's
// priority list (reorder with ▲/▼, switch items off, weights for Weights scoring), and Plan.
// `onPlan(settings, report)` runs the plan and returns the results HTML; `report(text)` shows its progress.
export function mountPlannerPanel({ document, anchor, catalogue, units, settingsStore, onPlan }) {
  writeStyles(document);
  document.getElementById(PANEL_ID)?.remove();
  const panel = document.createElement('div');
  panel.id = PANEL_ID;
  const settings = settingsStore.load();
  let resolved = resolveGoal(settings.goal, { catalogue, units, saved: settings.goals[settings.goal] });

  panel.innerHTML = `
    <h3>Relic Planner</h3>
    <div class="rp-controls">
      <label>Goal <select data-goal>${RELIC_GOALS.map((goal) => option(goal.id, goal.label, goal.id === settings.goal)).join('')}</select></label>
      <label>Villages <select data-mode>${MODES.map((mode) => option(mode.id, mode.label, mode.id === settings.mode)).join('')}</select></label>
      <label>Strategy <select data-strategy>${STRATEGIES.map((strategy) => option(strategy.id, strategy.label, strategy.id === settings.strategy)).join('')}</select></label>
      <label>Scoring <select data-scoring>${SCORINGS.map((scoring) => option(scoring.id, scoring.label, scoring.id === settings.scoring)).join('')}</select></label>
      <label><input type="checkbox" data-keep${settings.keepEquipped ? ' checked' : ''}> Keep equipped relics</label>
      <label><input type="checkbox" data-debug${settings.debug ? ' checked' : ''}> Debug</label>
    </div>
    <div data-coordinates-box${settings.mode === 'coordinates' ? '' : ' hidden'}>
      <label>Your village coordinates, for example <code>500|500 501|503</code> <textarea data-coordinates>${escapeHtml(settings.coordinates)}</textarea></label>
    </div>
    <p>Priority (first is most important):</p>
    <ol class="rp-priority" data-priority></ol>
    <p><button type="button" class="btn" data-plan>Plan</button> <span data-status role="status" aria-live="polite"></span></p>
    <div data-results></div>`;
  anchor.before(panel);
  panel.classList.toggle('rp-debug', Boolean(settings.debug));

  const $ = (selector) => panel.querySelector(selector);
  const save = () => settingsStore.save(settings);
  const saveItems = () => {
    settings.goals[settings.goal] = {
      order: resolved.items.map((item) => item.id),
      off: resolved.items.filter((item) => !item.enabled).map((item) => item.id),
      weights: Object.fromEntries(resolved.items.map((item) => [item.id, item.weight])),
    };
    save();
  };

  const renderPriority = () => {
    const weights = settings.scoring === 'weights';
    $('[data-priority]').innerHTML = resolved.items.map((item, index) => `
      <li data-item="${escapeHtml(item.id)}">
        <label><input type="checkbox" data-on${item.enabled ? ' checked' : ''}> ${escapeHtml(item.label)}</label>
        <button type="button" data-up aria-label="Move ${escapeHtml(item.label)} up"${index === 0 ? ' disabled' : ''}>▲</button>
        <button type="button" data-down aria-label="Move ${escapeHtml(item.label)} down"${index === resolved.items.length - 1 ? ' disabled' : ''}>▼</button>
        ${weights ? `<label>Weight <input type="number" min="0" step="1" data-weight value="${escapeHtml(item.weight)}"></label>` : ''}
        ${item.statIds.length === 0 ? '<em>(no matching stat)</em>' : ''}
      </li>`).join('');
  };
  renderPriority();

  $('[data-priority]').addEventListener('click', (event) => {
    const button = event.target.closest('button');
    if (!button) return;
    const index = resolved.items.findIndex((item) => item.id === button.closest('li').dataset.item);
    const target = button.hasAttribute('data-up') ? index - 1 : index + 1;
    if (index < 0 || target < 0 || target >= resolved.items.length) return;
    [resolved.items[index], resolved.items[target]] = [resolved.items[target], resolved.items[index]];
    saveItems();
    renderPriority();
  });
  $('[data-priority]').addEventListener('change', (event) => {
    const item = resolved.items.find((candidate) => candidate.id === event.target.closest('li')?.dataset.item);
    if (!item) return;
    if (event.target.hasAttribute('data-on')) item.enabled = event.target.checked;
    if (event.target.hasAttribute('data-weight')) {
      const weight = Number(event.target.value);
      item.weight = Number.isFinite(weight) && weight >= 0 ? weight : 0;
    }
    saveItems();
  });
  $('[data-goal]').addEventListener('change', (event) => {
    settings.goal = event.target.value;
    resolved = resolveGoal(settings.goal, { catalogue, units, saved: settings.goals[settings.goal] });
    save();
    renderPriority();
  });
  $('[data-mode]').addEventListener('change', (event) => {
    settings.mode = event.target.value;
    $('[data-coordinates-box]').hidden = settings.mode !== 'coordinates';
    save();
  });
  $('[data-strategy]').addEventListener('change', (event) => {
    settings.strategy = event.target.value;
    save();
  });
  $('[data-scoring]').addEventListener('change', (event) => {
    settings.scoring = event.target.value;
    save();
    renderPriority();
  });
  $('[data-keep]').addEventListener('change', (event) => {
    settings.keepEquipped = event.target.checked;
    save();
  });
  $('[data-debug]').addEventListener('change', (event) => {
    settings.debug = event.target.checked;
    panel.classList.toggle('rp-debug', settings.debug);
    save();
  });
  $('[data-coordinates]').addEventListener('change', (event) => {
    settings.coordinates = event.target.value;
    save();
  });

  const status = $('[data-status]');
  const results = $('[data-results]');
  const plan = async () => {
    settings.coordinates = $('[data-coordinates]').value;
    save();
    const button = $('[data-plan]');
    button.disabled = true;
    status.textContent = 'Planning…';
    try {
      results.innerHTML = await onPlan({ ...settings }, (text) => { status.textContent = text; });
      status.textContent = 'Done. Nothing was changed in the game: equip the relics yourself.';
    } catch (error) {
      status.textContent = error.message;
      notifyTribalWarsUI(document, 'error', `Relic Planner: ${error.message}`);
    } finally {
      button.disabled = false;
    }
  };
  $('[data-plan]').addEventListener('click', plan);
  return { panel, settings, plan, items: () => resolved.items };
}
