import { getWorld } from '../../shared/game-data.mjs';
import { ensureGameScreen } from '../../shared/game-page.mjs';
import { VILLAGE_OVERVIEW_SCREEN } from '../../shared/village-overview.mjs';
import { createWorldDataLoader } from '../../shared/world-config.mjs';
import { createNukeSettings } from './settings.mjs';
import { mountNukesToClear } from './nuke-ui.mjs';
import { readSource } from './sources.mjs';

// The world's unit stats from get_unit_info, cached for 7 days (the only request the script sends).
function defaultLoadUnits(window) {
  return createWorldDataLoader({ storage: window.localStorage, world: getWorld(window), send: (...args) => window.fetch(...args), DOMParser: window.DOMParser }).load('units');
}

// Runs on the village overview (your village) or a report (an enemy village). From anywhere else it opens the
// current village's overview. Reads the page only; nothing it does changes the game.
export async function runNukesToClear(window, { loadUnits = defaultLoadUnits } = {}) {
  const source = readSource(window);
  if (!source) {
    ensureGameScreen(window, VILLAGE_OVERVIEW_SCREEN);
    return null;
  }
  const unitStats = await loadUnits(window);
  return mountNukesToClear(window.document, { source, unitStats, settings: createNukeSettings(window.localStorage, getWorld(window)) });
}
