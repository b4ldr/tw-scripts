import { mountGamePreview } from './game-preview.mjs';
import { ensureGameScreen } from '../../shared/game-page.mjs';

try {
  if (ensureGameScreen(window, 'overview_villages')) mountGamePreview(document);
} catch (error) {
  alert(`Village Renamer: ${error.message}`);
}
