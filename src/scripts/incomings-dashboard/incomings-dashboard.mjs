import { getCurrentVillage, getWorld } from '../../shared/game-data.mjs';
import { getGameScreenUrl } from '../../shared/game-page.mjs';
import { INCOMINGS_MODE, INCOMINGS_SCREEN, isIncomingsPage } from '../../shared/incomings.mjs';
import { NIGHT_SETTINGS_MODE, NIGHT_SETTINGS_SCREEN, createNightBonusLoader } from '../../shared/night-bonus.mjs';
import { createWorldDataLoader } from '../../shared/world-config.mjs';
import { mountDashboard } from './dashboard-ui.mjs';

// Runs on Overviews > Incoming. From anywhere else it opens the incoming attacks there, keeping the
// village. Reads only the current page. Requests: your night bonus from the settings page
// (cached for 12 hours; the world settings only if the world has no personal night bonus) and renames, one
// per click.
export function runIncomingsDashboard(window) {
  if (!isIncomingsPage(window)) {
    window.location.assign(getGameScreenUrl(window.location, INCOMINGS_SCREEN, { mode: INCOMINGS_MODE, subtype: 'attacks' }));
    return null;
  }
  const send = (url, options) => window.fetch(url, { credentials: 'same-origin', ...options });
  const world = getWorld(window);
  const worldData = createWorldDataLoader({ storage: window.localStorage, world, send, DOMParser: window.DOMParser });
  const nightBonus = createNightBonusLoader({
    storage: window.localStorage,
    world,
    send,
    DOMParser: window.DOMParser,
    settingsUrl: getGameScreenUrl(window.location, NIGHT_SETTINGS_SCREEN, { mode: NIGHT_SETTINGS_MODE }),
    loadConfig: () => worldData.load('config'),
  });
  return mountDashboard({
    window,
    storage: window.localStorage,
    send,
    loadNightBonus: () => nightBonus.load(),
    getToken: () => window.csrf_token,
    villageId: getCurrentVillage(window).id,
    world,
  });
}
