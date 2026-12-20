import { getGameScreenUrl, isGameScreen } from '../../shared/game-page.mjs';
import { getCurrentVillage, getWorld } from '../../shared/game-data.mjs';
import { createSettingsStore } from './settings.mjs';
import { OVERVIEW_TABLE_ID, TABLE_ID, readOverviewSupportRows, readSupportRows } from './support-rows.mjs';
import { mountSupportPanel } from './support-ui.mjs';

// The two pages the script runs on.
export const PAGES = {
  place: { screen: 'place', parameters: { mode: 'units' } },
  overview: { screen: 'overview_villages', parameters: { mode: 'units', type: 'away_detail' } },
};

const plural = (count, one, many) => `${count} ${count === 1 ? one : many}`;

export function detectSupportPage(location) {
  return Object.keys(PAGES).find((page) => isGameScreen(location, PAGES[page].screen, PAGES[page].parameters)) ?? null;
}

// Reads the support on the given page and shows the panel. `origin` (the current village) is only
// used on the rally point; on the overview each support is measured from its own village.
export function colourSupportPage(document, { page, origin = null, store }) {
  if (page === 'overview') {
    const rows = readOverviewSupportRows(document);
    const villages = new Set(rows.map((entry) => entry.origin?.coord ?? entry.origin?.label)).size;
    const summary = `: ${plural(rows.length, 'support', 'supports')} sent from ${villages} of your villages on this page.`;
    return mountSupportPanel(document, { table: document.getElementById(OVERVIEW_TABLE_ID), rows, summary, store });
  }
  const rows = readSupportRows(document, origin);
  const from = origin?.coord ? ` from (${origin.coord})` : '';
  return mountSupportPanel(document, { table: document.getElementById(TABLE_ID), rows, summary: `${from}: ${plural(rows.length, 'supporting village', 'supporting villages')}.`, store });
}

// Runs on the rally point Troops tab (support this village has received) or on the support overview
// (support your villages have sent). From anywhere else it opens the support overview, with
// "Hide empty entries" on, as the game's own Support tab link does.
// Reads the page only: no requests are sent.
export function runSupportDistance(window) {
  const page = detectSupportPage(window.location);
  if (!page) {
    window.location.assign(getGameScreenUrl(window.location, PAGES.overview.screen, { ...PAGES.overview.parameters, filter_villages: 1 }));
    return null;
  }
  const store = createSettingsStore(window.localStorage, getWorld(window));
  if (page === 'overview') return colourSupportPage(window.document, { page, store });
  return colourSupportPage(window.document, { page: 'place', origin: getCurrentVillage(window), store });
}
