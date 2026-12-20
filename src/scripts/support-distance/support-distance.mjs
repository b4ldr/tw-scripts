import { ensureGameScreen } from '../../shared/game-page.mjs';
import { getCurrentVillage, getWorld } from '../../shared/game-data.mjs';
import { createSettingsStore } from './settings.mjs';
import { readSupportRows } from './support-rows.mjs';
import { mountSupportPanel } from './support-ui.mjs';

// Runs on the rally point Troops tab (screen=place&mode=units); from anywhere else it goes there first.
// Reads the page only: no requests are sent.
export function runSupportDistance(window) {
  if (!ensureGameScreen(window, 'place', { mode: 'units' })) return null;
  const origin = getCurrentVillage(window);
  const store = createSettingsStore(window.localStorage, getWorld(window));
  const rows = readSupportRows(window.document, origin);
  return mountSupportPanel(window.document, { rows, origin, store });
}
