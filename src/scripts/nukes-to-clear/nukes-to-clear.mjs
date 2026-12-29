import { getWorld } from '../../shared/game-data.mjs';
import { ensureGameScreen } from '../../shared/game-page.mjs';
import { VILLAGE_OVERVIEW_SCREEN } from '../../shared/village-overview.mjs';
import { createWorldDataLoader } from '../../shared/world-config.mjs';
import { readNightBonus } from '../../shared/night-bonus.mjs';
import { createNukeSettings } from './settings.mjs';
import { mountNukesToClear } from './nuke-ui.mjs';
import { readSource } from './sources.mjs';

// The world's unit stats (get_unit_info) and settings (get_config, for the night bonus), each cached for 7 days.
// These are the only requests the script sends.
function worldData(window) {
  return createWorldDataLoader({ storage: window.localStorage, world: getWorld(window), send: (...args) => window.fetch(...args), DOMParser: window.DOMParser });
}
const defaultLoadUnits = (window) => worldData(window).load('units');
const defaultLoadConfig = (window) => worldData(window).load('config');

// Runs on the village overview (your village) or a report (an enemy village). From anywhere else it opens the
// current village's overview. Reads the page only; nothing it does changes the game.
export async function runNukesToClear(window, { loadUnits = defaultLoadUnits, loadConfig = defaultLoadConfig } = {}) {
  const source = readSource(window);
  if (!source) {
    ensureGameScreen(window, VILLAGE_OVERVIEW_SCREEN);
    return null;
  }
  const unitStats = await loadUnits(window);
  const night = readNightBonus(await loadConfig(window));
  return mountNukesToClear(window.document, { source, unitStats, night, settings: createNukeSettings(window.localStorage, getWorld(window)) });
}
