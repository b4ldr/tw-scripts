import { fieldDistance } from './coordinates.mjs';
import { RELIC_STAT_CAP } from './relics.mjs';

// A relic covers its host village and every village within `range` fields in a straight line.
// Matches the game's own range outlines on a live map: 13, 29 and 49 fields for ranges 2, 3 and 4.
export function relicCovers(host, village, range) {
  return fieldDistance(host, village) <= range;
}

export function coveredVillages(host, villages, range) {
  return villages.filter((village) => relicCovers(host, village, range));
}

// Totals are raw (uncapped) sums: Map villageId → Map statId → %. Keeping them raw lets a relic be taken
// away again; the cap is applied whenever a total is read.
export function cappedTotal(totals, villageId, statId, cap = RELIC_STAT_CAP) {
  return Math.min(totals.get(villageId)?.get(statId) ?? 0, cap);
}

// Adds (sign 1) or removes (sign -1) a relic's buffs in each village.
export function addBuffs(totals, buffs, villageIds, sign = 1) {
  for (const villageId of villageIds) {
    let stats = totals.get(villageId);
    if (!stats) totals.set(villageId, (stats = new Map()));
    for (const { id, value } of buffs) stats.set(id, (stats.get(id) ?? 0) + sign * value);
  }
  return totals;
}

// The capped % the buffs would add over the villages, counting only `statIds` (all stats when omitted).
// Buffs stack only on the same stat id, and each stat stops at the cap.
export function buffGain(totals, buffs, villageIds, statIds = null, cap = RELIC_STAT_CAP) {
  let gain = 0;
  for (const villageId of villageIds) {
    const extra = new Map();
    for (const { id, value } of buffs) {
      if (statIds && !statIds.has(id)) continue;
      extra.set(id, (extra.get(id) ?? 0) + value);
    }
    for (const [id, value] of extra) {
      const raw = totals.get(villageId)?.get(id) ?? 0;
      gain += Math.min(raw + value, cap) - Math.min(raw, cap);
    }
  }
  return gain;
}
