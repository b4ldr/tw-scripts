import { getGameData, getWorld } from '../../shared/game-data.mjs';
import { getGameScreenUrl } from '../../shared/game-page.mjs';
import { RELICS_MODE, RELICS_SCREEN, isRelicsPage } from '../../shared/relics.mjs';
import { createRequestThrottle } from '../../shared/request-throttle.mjs';
import { createVillageLoader, readRelicsPage, targetsFromCoordinates } from './load-data.mjs';
import { createSettingsStore, mountPlannerPanel } from './planner-panel.mjs';
import { planRelics } from './placement.mjs';
import { renderPlan } from './table-view.mjs';

// Mounts the planner on the relics page (Inventory tab). Reads the relics from the page; one request
// for your village list (POST load_villages_from_group, group 0) on the first Plan. Nothing is equipped.
export function mountRelicPlanner({ window, document = window.document, send, storage = window.localStorage, gameData = getGameData(window), now = () => window.performance?.now?.() ?? Date.now() }) {
  const { relics, catalogue } = readRelicsPage(document);
  const anchor = document.getElementById('page_inventory') ?? document.getElementById('relics_container');
  if (!anchor) throw new Error('The relic inventory was not found on this page.');
  const villageLoader = createVillageLoader({
    send,
    document,
    villageId: gameData.village?.id,
    waitForSlot: createRequestThrottle({ intervalMs: 300, wait: (ms) => new Promise((resolve) => window.setTimeout(resolve, ms)), now }),
  });
  const settingsStore = createSettingsStore(storage, getWorld(window));
  return mountPlannerPanel({
    document,
    anchor,
    catalogue,
    units: Array.isArray(gameData.units) ? gameData.units : [],
    settingsStore,
    async onPlan(settings, items, goalWarnings) {
      const villages = await villageLoader.allVillages();
      const extraWarnings = [...goalWarnings];
      let targets = villages;
      if (settings.mode === 'coordinates') {
        const result = targetsFromCoordinates(settings.coordinates, villages);
        targets = result.targets;
        if (result.notYours.length) extraWarnings.push(`Not your villages, ignored: ${result.notYours.join(', ')}.`);
      }
      const plan = planRelics({ relics, catalogue, villages, targets, items, strategy: settings.strategy, scoring: settings.scoring, keepEquipped: settings.keepEquipped });
      return renderPlan(plan, { location: window.location, extraWarnings });
    },
  });
}

// Runs on the relics page, Inventory tab. From anywhere else it opens that page, keeping the village.
export function runRelicPlanner(window) {
  if (!isRelicsPage(window.location)) {
    window.location.assign(getGameScreenUrl(window.location, RELICS_SCREEN, { mode: RELICS_MODE }));
    return null;
  }
  const send = (url, options) => window.fetch(url, { credentials: 'same-origin', ...options });
  return mountRelicPlanner({ window, send });
}
