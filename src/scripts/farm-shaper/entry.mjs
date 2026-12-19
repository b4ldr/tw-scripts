import { runFarmShaper } from './farm-shaper.mjs';

runFarmShaper(window).catch((error) => alert(`Farm Shaper: ${error.message}`));
