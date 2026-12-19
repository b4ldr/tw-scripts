import { getGameScreenUrl, isGameScreen } from '../../shared/game-page.mjs';
import { getCurrentVillage, getWorld } from '../../shared/game-data.mjs';
import { createWorldDataLoader } from '../../shared/world-config.mjs';
import { parseReport } from '../../shared/report.mjs';
import { notifyTribalWarsUI } from '../../shared/tribal-wars-ui.mjs';
import { createPlanStore } from './plan-store.mjs';
import { mountReportUI } from './report-ui.mjs';
import { applyAttackTab, applyTabTarget, mountRallyUI } from './rally-ui.mjs';

export async function runFarmShaper(window) {
  const { document, location } = window;
  const worldName = getWorld(window);
  const store = createPlanStore(window.localStorage, worldName);
  const parameters = new URLSearchParams(location.search);

  if (isGameScreen(location, 'place')) {
    if (parameters.get('try') === 'confirm' || document.querySelector('select[name="building"]')) return applyTabTarget(document, { store });
    // In a tab opened by the dialog, fill that tab's own attack instead of opening the dialog again.
    const attack = applyAttackTab(document, { store });
    if (attack) return attack;
    return mountRallyUI(document, { store, getRallyPointUrl: (targetId) => getGameScreenUrl(location, 'place', { target: targetId }) });
  }

  if (isGameScreen(location, 'report') && parameters.get('view')) {
    let world = {};
    try {
      world = await createWorldDataLoader({ storage: window.localStorage, world: worldName, send: (...args) => window.fetch(...args), DOMParser: window.DOMParser }).loadAll();
    } catch {
      notifyTribalWarsUI(document, 'error', 'World settings could not be loaded; using standard rules.');
    }
    let currentVillage = null;
    try { currentVillage = getCurrentVillage(window); } catch { currentVillage = null; }
    return mountReportUI(document, {
      report: parseReport(document),
      world,
      store,
      currentVillage,
      getRallyPointUrl: (targetId) => getGameScreenUrl(location, 'place', { target: targetId }),
      navigate: (url) => location.assign(url),
    });
  }

  throw new Error('Open a scout report (or the rally point for a saved plan) and run the script again.');
}

