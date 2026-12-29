import { clearRelicActionHash, confirmEquipRelic, confirmRemoveRelic, readGameRelics } from '../../shared/relic-actions.mjs';
import { relicState } from '../../shared/relics.mjs';

const STUCK = {
  cooldown: 'it was equipped less than 24 hours ago',
  locked: 'the village\'s loyalty is below 100',
  inactive: 'it is inactive after a conquest',
  trade: 'it is offered in a trade',
};

// Why a relic can't leave its village, or null if it can.
function stuckReason(relic) {
  return STUCK[relicState(relic).state] ?? null;
}

// The second click: the relics page was opened from a planner link (#tw-relic=equip|remove:relic:village).
// Each click opens one of the game's own confirmation boxes, and only your confirmation sends anything:
// a village that holds another relic gets Remove first, then a click on the quickbar link again gets Equip.
// Returns { status: 'equip' | 'remove' | 'done' | 'error', message }.
export function applyRelicChange({ window, action }) {
  const { relics, villageId, villageRelic, canEquip } = readGameRelics(window);
  const relic = relics.find((entry) => entry.id === action.relicId);
  const done = (message) => {
    clearRelicActionHash(window);
    return { status: 'done', message };
  };
  if (villageId !== action.villageId) return { status: 'error', message: 'This link is for another village. Open the change from the planner again.' };
  if (!relic) return done('That relic is no longer in your inventory. Nothing to do.');

  if (action.type === 'remove') {
    if (villageRelic?.id !== relic.id) return done(`${relic.name} is not in this village any more. Nothing to do.`);
    const reason = stuckReason(relic);
    if (reason) return { status: 'error', message: `${relic.name} can't be removed yet: ${reason}.` };
    confirmRemoveRelic(window);
    return { status: 'remove', message: `Confirm in the game's box to remove ${relic.name}.` };
  }

  if (villageRelic?.id === relic.id) return done(`${relic.name} is equipped in this village. Done.`);
  if (villageRelic) {
    const reason = stuckReason(villageRelic);
    if (reason) return { status: 'error', message: `${villageRelic.name} is in this village and can't be removed yet: ${reason}.` };
    confirmRemoveRelic(window);
    return { status: 'remove', message: `First remove ${villageRelic.name}: confirm in the game's box. Then click the quickbar link again to equip ${relic.name}.` };
  }
  if (relic.villageId) {
    const reason = stuckReason(relic);
    if (reason) return { status: 'error', message: `${relic.name} can't be moved yet: ${reason}.` };
  } else if (relicState(relic).state === 'trade') return { status: 'error', message: `${relic.name} can't be equipped: ${STUCK.trade}.` };
  if (!canEquip) return { status: 'error', message: 'The game does not allow equipping a relic here right now. If all relic slots are in use, make the changes under Remove first in the plan.' };
  confirmEquipRelic(window, relic.id);
  return { status: 'equip', message: `Confirm in the game's box to equip ${relic.name}.` };
}
