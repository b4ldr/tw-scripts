import { runNukeCounter } from './nuke-counter.mjs';

runNukeCounter(window).catch((error) => alert(`Nuke Counter: ${error.message}`));
