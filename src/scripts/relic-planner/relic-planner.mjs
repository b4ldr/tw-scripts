import { getGameData, getWorld } from '../../shared/game-data.mjs';
import { getGameScreenUrl } from '../../shared/game-page.mjs';
import { RELICS_MODE, RELICS_SCREEN, isRelicsPage } from '../../shared/relics.mjs';
import { readRelicActionHash } from '../../shared/relic-actions.mjs';
import { createRequestThrottle } from '../../shared/request-throttle.mjs';
import { notifyTribalWarsUI } from '../../shared/tribal-wars-ui.mjs';
import { applyRelicChange } from './apply-change.mjs';
import { activeGroupId, ALL_GROUP_ID } from '../../shared/village-groups.mjs';
import { createVillageLoader, readRelicsPage, targetsFromCoordinates, targetsFromGroup } from './load-data.mjs';
import { createSettingsStore, mountPlannerPanel } from './planner-panel.mjs';
import { planRelics } from './placement.mjs';
import { renderPlan } from './table-view.mjs';

// Mounts the planner on the relics page (Inventory tab). Reads the relics from the page; one request
// for your village list (POST load_villages_from_group, group 0) on the first Plan, and one for the group
// active in the game (game_data.group_id) in Active group mode. Hosts can be any of your villages.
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
      const plan = planRelics({ relics, catalogue, villages, targets, items, strategy: settings.strategy, scoring: settings.scoring, keepEquipped: settings.keepEquipped });
      return renderPlan(plan, { location: window.location, extraWarnings });
    },
  });
}

// On a relics page opened from a planner link (#tw-relic=…), a click makes that change through the game's
// own confirmation box; otherwise it shows the planner.
export function startRelicPlanner({ window, send, gameData }) {
  const action = readRelicActionHash(window.location);
  if (!action) return mountRelicPlanner({ window, send, gameData });
  const result = applyRelicChange({ window, action });
  const message = `Relic Planner: ${result.message}`;
  if (!notifyTribalWarsUI(window.document, result.status === 'error' ? 'error' : 'success', message)) window.alert?.(message);
  return { applied: result };
}

// Runs on the relics page, Inventory tab. From anywhere else it opens that page, keeping the village.
export function runRelicPlanner(window) {
  if (!isRelicsPage(window.location)) {
    window.location.assign(getGameScreenUrl(window.location, RELICS_SCREEN, { mode: RELICS_MODE }));
    return null;
  }
  const send = (url, options) => window.fetch(url, { credentials: 'same-origin', ...options });
  return startRelicPlanner({ window, send });
}
