import { gameMap } from '../../shared/game-globals.mjs';
import { getGameData, getWorld } from '../../shared/game-data.mjs';
import { getGameScreenUrl, isGameScreen } from '../../shared/game-page.mjs';
import { MAP_SCREEN, addMapOverlay, focusMap } from '../../shared/map-overlay.mjs';
import { RELICS_MODE, RELICS_SCREEN, isRelicsPage } from '../../shared/relics.mjs';
import { readRelicActionHash } from '../../shared/relic-actions.mjs';
import { createRequestThrottle } from '../../shared/request-throttle.mjs';
import { notifyTribalWarsUI } from '../../shared/tribal-wars-ui.mjs';
import { activeGroupId, ALL_GROUP_ID } from '../../shared/village-groups.mjs';
import { applyRelicChange } from './apply-change.mjs';
import { renderComparison } from './compare.mjs';
import { createVillageLoader, fetchRelicSlots, fetchRelicsPage, readRelicsPage, targetsFromCoordinates, targetsFromGroup } from './load-data.mjs';
import { resolveGoal } from './goals.mjs';
import { drawMarks, mapMarks, renderMapLegend } from './map-view.mjs';
import { createSettingsStore, mountPlannerPanel } from './planner-panel.mjs';
import { STRATEGIES, planRelics } from './placement.mjs';
import { renderPlan } from './table-view.mjs';

// The planner panel and its Plan run, shared by both views. `loadRelics` gives { relics, catalogue }
// (from the page itself, or one GET on the map); `show(plan, extraWarnings)` returns the results HTML.
// Requests: your relic slots (GET of the relics Overview tab) and your village list (POST
// load_villages_from_group, group 0) on the first Plan, and the group active in the game
// (game_data.group_id) in Active group mode; each once per run. Hosts can be any of your villages.
function mountPlanner({ window, document, send, storage, gameData, now, open, anchor, catalogue, loadRelics, show }) {
  const waitForSlot = createRequestThrottle({ intervalMs: 300, wait: (ms) => new Promise((resolve) => window.setTimeout(resolve, ms)), now });
  const villageLoader = createVillageLoader({ send, document, villageId: gameData.village?.id, waitForSlot });
  let slotsLoaded = null;
  // Lets the browser draw and handle clicks between the planner's batches of work.
  const pause = () => new Promise((resolve) => window.setTimeout(resolve, 0));
  const units = Array.isArray(gameData.units) ? gameData.units : [];
  const mounted = mountPlannerPanel({
    document,
    anchor,
    catalogue,
    units,
    settingsStore: createSettingsStore(storage, getWorld(window)),
    async onPlan(settings, report = () => {}) {
      const { relics, catalogue: stats } = await loadRelics(waitForSlot);
      slotsLoaded ??= fetchRelicSlots({ send, document, location: window.location, waitForSlot });
      const { slots: maxSlots, warning: slotWarning } = await slotsLoaded;
      // The goal's items with the saved order, switches and weights, matched to the loaded stat list
      // (on the map the panel was drawn before the stat list was known).
      const { items, warnings: goalWarnings } = resolveGoal(settings.goal, { catalogue: stats, units, saved: settings.goals?.[settings.goal] ?? {} });
      const villages = await villageLoader.allVillages();
      const extraWarnings = [...goalWarnings, ...(slotWarning ? [slotWarning] : [])];
      let targets = villages;
      if (settings.mode === 'group') {
        const groupId = activeGroupId(gameData);
        if (groupId === ALL_GROUP_ID) extraWarnings.push('No group is active in the game (it shows all villages), so all your villages are planned for.');
        else {
          targets = targetsFromGroup(await villageLoader.groupVillages(groupId), villages);
          if (targets.length === 0) throw new Error('The group active in the game has no villages. Pick another group in the game, reload this page and run the script again.');
        }
      }
      if (settings.mode === 'coordinates') {
        const result = targetsFromCoordinates(settings.coordinates, villages);
        targets = result.targets;
        if (result.notYours.length) extraWarnings.push(`Not your villages, ignored: ${result.notYours.join(', ')}.`);
      }
      const planWith = (strategy, onProgress) => planRelics({ relics, catalogue: stats, villages, targets, items, strategy, scoring: settings.scoring, keepEquipped: settings.keepEquipped, maxSlots, pause, now, onProgress });
      const plan = await planWith(settings.strategy, (text) => report(`Planning… ${text}`));
      // For Debug (hidden until ticked): every strategy with the same settings. Calculation only, no requests.
      const plans = [];
      for (const { id, label } of STRATEGIES) {
        plans.push({ strategy: id, plan: id === settings.strategy ? plan : await planWith(id, () => report(`Comparing strategies… ${label}`)) });
      }
      return show(plan, extraWarnings) + renderComparison(plans, settings.strategy);
    },
  });
  // Open ↗ opens the change's relics page in a new tab from here, so a click handler of the game's page
  // can't swallow the link.
  mounted.panel.addEventListener('click', (event) => {
    const link = event.target.closest?.('a[data-open-relics]');
    if (!link) return;
    event.preventDefault();
    event.stopPropagation();
    open(link.href);
  });
  return mounted;
}

// Injected dependencies, with the page's own as defaults (an `undefined` option keeps the default).
function dependencies(window, options) {
  const given = Object.fromEntries(Object.entries(options).filter(([, value]) => value !== undefined));
  return { document: window.document, storage: window.localStorage, gameData: getGameData(window), now: () => window.performance?.now?.() ?? Date.now(), open: (url) => window.open(url, '_blank'), ...given };
}

// The relics page (Inventory tab): relics from the page itself, results as tables.
export function mountRelicPlanner({ window, send, ...options }) {
  const { document, storage, gameData, now, open } = dependencies(window, options);
  const { relics, catalogue } = readRelicsPage(document);
  const anchor = document.getElementById('page_inventory') ?? document.getElementById('relics_container');
  if (!anchor) throw new Error('The relic inventory was not found on this page.');
  return mountPlanner({
    window, document, send, storage, gameData, now, open, anchor, catalogue,
    loadRelics: async () => ({ relics, catalogue }),
    show: (plan, extraWarnings) => renderPlan(plan, { location: window.location, extraWarnings }),
  });
}

// The map: relics from one GET of the relics page (on the first Plan), the plan drawn on the map (numbered
// villages, shaded ranges) and a legend. Until the relics are loaded the panel can't check the goal's items
// against the world's stat list, so it lists them all.
// Unverified in a live game: the map page's layout (#map_whole) and the drawing hooks (map-overlay.mjs).
export function mountRelicPlannerOnMap({ window, send, ...options }) {
  const { document, storage, gameData, now, open } = dependencies(window, options);
  const anchor = document.getElementById('map_whole') ?? document.getElementById('map')?.parentElement ?? document.getElementById('content_value');
  if (!anchor || !gameMap(window)) throw new Error('The game map was not found on this page.');
  let loaded = null;
  let overlay = null;
  const mounted = mountPlanner({
    window, document, send, storage, gameData, now, open, anchor, catalogue: new Map(),
    loadRelics: (waitForSlot) => {
      loaded ??= fetchRelicsPage({ send, document, location: window.location, waitForSlot }).catch((error) => {
        loaded = null;
        throw error;
      });
      return loaded;
    },
    show: (plan, extraWarnings) => {
      const marks = mapMarks(plan, gameMap(window).relics?.quality_info);
      overlay = addMapOverlay(window, { id: 'relic-planner', draw: (context, view) => drawMarks(context, marks, view) });
      return renderMapLegend(plan, marks, { location: window.location, extraWarnings });
    },
  });
  mounted.panel.addEventListener('click', (event) => {
    const button = event.target.closest?.('[data-focus]');
    if (!button) return;
    event.preventDefault();
    const [x, y] = button.dataset.focus.split('|').map(Number);
    focusMap(window, x, y);
  });
  return { ...mounted, overlay: () => overlay };
}

// On a relics page opened from a planner link (#tw-relic=…), a click makes that change through the game's
// own confirmation box; otherwise it shows the planner.
export function startRelicPlanner({ window, send, gameData, open }) {
  const action = readRelicActionHash(window.location);
  if (!action) return mountRelicPlanner({ window, send, gameData, open });
  const result = applyRelicChange({ window, action });
  const message = `Relic Planner: ${result.message}`;
  if (!notifyTribalWarsUI(window.document, result.status === 'error' ? 'error' : 'success', message)) window.alert?.(message);
  return { applied: result };
}

// Runs on the relics page (Inventory tab) or the map. From anywhere else it opens the relics page,
// keeping the village.
export function runRelicPlanner(window) {
  const send = (url, options) => window.fetch(url, { credentials: 'same-origin', ...options });
  if (isGameScreen(window.location, MAP_SCREEN)) return mountRelicPlannerOnMap({ window, send });
  if (!isRelicsPage(window.location)) {
    window.location.assign(getGameScreenUrl(window.location, RELICS_SCREEN, { mode: RELICS_MODE }));
    return null;
  }
  return startRelicPlanner({ window, send });
}
