import { mountGamePreview } from './game-preview.mjs';
import { mountCanary } from './canary-ui.mjs';
import { ensureGameScreen } from '../../shared/game-page.mjs';

try {
  if (ensureGameScreen(window, 'overview_villages')) {
    mountCanary(document, mountGamePreview(document), {
      getToken: () => window.csrf_token,
      send: (...args) => window.fetch(...args),
      confirm: (village, { force = false } = {}) => window.confirm(`Rename ONE village on ${location.host}?\n\nVillage: ${village.name} (${village.coordinates}) [${village.id}]\nNew name: ${village.proposedName}${force ? '\nForce rename is enabled.' : ''}\n\nThis changes the game.`),
    });
  }
} catch (error) {
  alert(`Village Renamer: ${error.message}`);
}
