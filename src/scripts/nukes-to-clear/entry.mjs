import { runNukesToClear } from './nukes-to-clear.mjs';

runNukesToClear(window).catch((error) => alert(`Nukes to Clear: ${error.message}`));
