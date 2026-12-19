import { mountGamePreview } from './game-preview.mjs';
import { mountBulk } from './bulk-ui.mjs';
import { ensureGameScreen } from '../../shared/game-page.mjs';

try {
  if (ensureGameScreen(window, 'overview_villages')) {
    mountBulk(document, mountGamePreview(document), {
      confirm: (changes, { action = 'rename', force = false } = {}) => window.confirm(`${action === 'restore' ? 'Restore' : 'Rename'} ${changes.length} villages on ${location.host}?\n\nOnly villages on this page are included. Check the preview before confirming.${force ? ' Matching names will also be reapplied.' : ''} Names are not backed up automatically.\n\nThis changes the game.`),
      getToken: () => window.csrf_token,
      send: (...args) => window.fetch(...args),
    });
  }
} catch (error) {
  alert(`Village Renamer: ${error.message}`);
}
