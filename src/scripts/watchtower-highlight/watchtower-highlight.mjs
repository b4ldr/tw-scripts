import { getGameScreenUrl, isGameScreen } from '../../shared/game-page.mjs';
import { INCOMINGS_MODE, INCOMINGS_SCREEN, INCOMINGS_TABLE_ID, readIncomingCommands } from '../../shared/incomings.mjs';
import { mountHighlightPanel } from './highlight-ui.mjs';

// The incoming overview, by URL or by game_data (the game can remember the last overview mode, so the
// URL may not carry mode=incomings).
export function isIncomingsPage(window) {
  if (isGameScreen(window.location, INCOMINGS_SCREEN, { mode: INCOMINGS_MODE })) return true;
  const data = window.game_data;
  return window.location.pathname === '/game.php' && data?.screen === INCOMINGS_SCREEN && data?.mode === INCOMINGS_MODE;
}

export function highlightIncomings(document) {
  const commands = readIncomingCommands(document);
  return mountHighlightPanel(document, { table: document.getElementById(INCOMINGS_TABLE_ID), commands });
}

// Runs on Overviews > Incoming. From anywhere else it opens the incoming attacks there, keeping the
// village and sitter context. Reads the page only: no requests are sent.
export function runWatchtowerHighlight(window) {
  if (!isIncomingsPage(window)) {
    window.location.assign(getGameScreenUrl(window.location, INCOMINGS_SCREEN, { mode: INCOMINGS_MODE, subtype: 'attacks' }));
    return null;
  }
  return highlightIncomings(window.document);
}
