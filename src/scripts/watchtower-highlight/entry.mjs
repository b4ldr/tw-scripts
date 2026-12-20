import { runWatchtowerHighlight } from './watchtower-highlight.mjs';

try {
  runWatchtowerHighlight(window);
} catch (error) {
  alert(`Watchtower Highlight: ${error.message}`);
}
