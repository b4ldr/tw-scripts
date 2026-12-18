import { mountGamePreview } from './game-preview.mjs';

try {
  mountGamePreview(document);
} catch (error) {
  alert(`Village Renamer: ${error.message}`);
}