import { runIncomingTagger } from './incoming-tagger.mjs';

try {
  runIncomingTagger(window);
} catch (error) {
  alert(`Incoming Tagger: ${error.message}`);
}
