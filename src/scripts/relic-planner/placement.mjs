import { MAX_RELIC_VILLAGES, RELIC_STAT_CAP, relicBuffs, relicState } from '../../shared/relics.mjs';
import { addBuffs, cappedTotal, relicCovers } from '../../shared/relic-coverage.mjs';
import { compareScores, itemUtility, scoreVector } from './scoring.mjs';

export const STRATEGIES = [
  { id: 'total', label: 'Max total benefit' },
  { id: 'coverage', label: 'Max coverage' },
  { id: 'greedy', label: 'Greedy (fill one village first)' },
];

const CAP = RELIC_STAT_CAP;
const EPSILON = 1e-9;
const MAX_SWAP_ROUNDS = 30;
// How often it checks the clock (placements tried), and how long it may run before it pauses, so the page
// stays responsive on large accounts without slowing down small ones.
export const CHECK_EVERY = 500;
export const PAUSE_AFTER_MS = 40;
const USABLE = new Set(['free', 'equipped', 'locked', 'cooldown']);

function compareKeys(a, b) {
  return compareScores(a, b);
}

// Plans where to equip relics. Nothing is sent: it only calculates.
// relics: from parseRelicInventory. catalogue: the world's stat list. villages: all your villages (hosts).
// targets: the villages to optimise (a subset of `villages`). items: the goal's items in priority order.
// strategy: total | coverage | greedy. scoring: balanced | weights | strict.
// keepEquipped: leave every equipped relic where it is (relics on cooldown or locked never move).
// maxSlots: your relic slots. pause(): awaited after PAUSE_AFTER_MS of work by the clock `now()` (ms), to let
// the browser draw. onProgress(text): how far it is, for example "relic 3 of 10".
export async function planRelics({ relics, catalogue, villages, targets, items, strategy = 'total', scoring = 'balanced', keepEquipped = false, maxSlots = MAX_RELIC_VILLAGES, pause = async () => {}, now = () => Date.now(), onProgress = () => {} }) {
  const warnings = [];
  const villageById = new Map(villages.map((village) => [village.id, village]));
  const entries = relics.map((relic) => ({ relic, ...relicState(relic), buffs: relicBuffs(relic, catalogue) }));
  const usable = entries.filter((entry) => USABLE.has(entry.state));

  // Items no usable relic can help would sit at 0 and block every comparison: leave them out.
  const activeItems = items.filter((item) => item.enabled !== false && item.statIds.length > 0).filter((item) => {
    const helped = usable.some((entry) => entry.buffs.some((buff) => item.statIds.includes(buff.id)));
    if (!helped) warnings.push(`${item.label}: none of your relics has a stat for it, so it is left out.`);
    return helped;
  });

  const statIndex = new Map();
  const itemOfStat = [];
  activeItems.forEach((item, itemIndex) => {
    for (const id of item.statIds) {
      if (!statIndex.has(id)) {
        statIndex.set(id, itemOfStat.length);
        itemOfStat.push(itemIndex);
      }
    }
  });
  const S = itemOfStat.length;
  const I = activeItems.length;
  const T = targets.length;
  const targetIndex = new Map(targets.map((village, index) => [village.id, index]));

  for (const entry of entries) {
    const merged = new Map();
    for (const buff of entry.buffs) {
      const s = statIndex.get(buff.id);
      if (s !== undefined) merged.set(s, (merged.get(s) ?? 0) + buff.value);
    }
    entry.goal = [...merged].map(([s, value]) => ({ s, value }));
    entry.itemList = [...new Set(entry.goal.map(({ s }) => itemOfStat[s]))];
    entry.signature = `${entry.relic.range}|${entry.goal.map(({ s, value }) => `${s}:${value}`).sort().join(',')}`;
  }

  const inRangeCache = new Map();
  const targetsInRange = (hostId, range) => {
    const key = `${hostId}|${range}`;
    let list = inRangeCache.get(key);
    if (!list) {
      const host = villageById.get(hostId);
      list = host ? Int32Array.from(targets.flatMap((village, index) => (relicCovers(host, village, range) ? [index] : []))) : new Int32Array(0);
      inRangeCache.set(key, list);
    }
    return list;
  };

  // Plan state: raw (uncapped) totals per target and goal stat, capped coverage per item, and per target
  // and item the capped % (itemValue) and what it counts for in the score (scored: see itemUtility).
  const raw = new Float64Array(T * S);
  const goalSum = new Float64Array(T);
  const coverage = new Float64Array(I);
  const itemValue = new Float64Array(T * I);
  const scored = new Float64Array(I);
  const itemCap = activeItems.map((item) => CAP * item.statIds.length);
  const utility = (i, value) => itemUtility(value, itemCap[i], scoring);
  let coveredCount = 0;
  const apply = (entry, hostId, sign) => {
    for (const t of targetsInRange(hostId, entry.relic.range)) {
      const wasCovered = goalSum[t] > EPSILON;
      for (const { s, value } of entry.goal) {
        const index = t * S + s;
        const before = Math.min(raw[index], CAP);
        raw[index] += sign * value;
        const change = Math.min(raw[index], CAP) - before;
        const i = itemOfStat[s];
        coverage[i] += change;
        if (change !== 0) {
          const old = itemValue[t * I + i];
          itemValue[t * I + i] = old + change;
          scored[i] += utility(i, old + change) - utility(i, old);
        }
        goalSum[t] += sign * value;
      }
      const isCovered = goalSum[t] > EPSILON;
      if (isCovered !== wasCovered) coveredCount += isCovered ? 1 : -1;
    }
  };
  const scratch = new Float64Array(I);
  const added = new Float64Array(I);
  // Fills `scratch` with what the pair would add to the score. Returns how many uncovered targets it
  // reaches and its waste: the goal % the cap would cut off.
  const delta = (entry, hostId) => {
    scratch.fill(0);
    let newlyCovered = 0;
    let waste = 0;
    for (const t of targetsInRange(hostId, entry.relic.range)) {
      let gained = false;
      for (const i of entry.itemList) added[i] = 0;
      for (const { s, value } of entry.goal) {
        const index = t * S + s;
        const gain = Math.min(raw[index] + value, CAP) - Math.min(raw[index], CAP);
        added[itemOfStat[s]] += gain;
        waste += value - gain;
        if (value > 0) gained = true;
      }
      for (const i of entry.itemList) {
        if (added[i] === 0) continue;
        const old = itemValue[t * I + i];
        scratch[i] += utility(i, old + added[i]) - utility(i, old);
      }
      if (gained && goalSum[t] <= EPSILON) newlyCovered += 1;
    }
    return { newlyCovered, waste };
  };
  const vector = (values) => scoreVector(values, activeItems, T, scoring);
  const vectorWithScratch = () => vector(Array.from(scored, (value, index) => value + scratch[index]));
  const currentVector = () => vector(scored);
  const villageCoverage = (t, entry = null, hostId = null) => {
    const values = new Float64Array(I);
    for (let s = 0; s < S; s += 1) values[itemOfStat[s]] += Math.min(raw[t * S + s], CAP);
    if (entry && targetsInRange(hostId, entry.relic.range).includes(t)) {
      for (const { s, value } of entry.goal) {
        const index = t * S + s;
        values[itemOfStat[s]] += Math.min(raw[index] + value, CAP) - Math.min(raw[index], CAP);
      }
    }
    return scoreVector(values, activeItems, 1, scoring);
  };

  // Who stays where.
  const occupied = new Set();
  const fixed = [];
  const movable = [];
  const pool = [];
  for (const entry of entries) {
    if (entry.state === 'trade') continue;
    if (entry.state === 'inactive') {
      if (entry.relic.villageId) occupied.add(entry.relic.villageId);
      fixed.push(entry);
    } else if (entry.state === 'locked' || entry.state === 'cooldown' || (entry.state === 'equipped' && keepEquipped)) {
      occupied.add(entry.relic.villageId);
      fixed.push(entry);
    } else if (entry.state === 'equipped') movable.push(entry);
    else pool.push(entry);
  }
  const fixedActive = fixed.filter((entry) => entry.state !== 'inactive');
  for (const entry of fixedActive) {
    if (villageById.has(entry.relic.villageId)) apply(entry, entry.relic.villageId, 1);
    else warnings.push(`${entry.relic.name} is in village ${entry.relic.villageId}, which is not in your village list, so its buffs are not counted.`);
  }
  const before = { coverage: null, covered: 0 };
  {
    // "Now": every active relic where it is today.
    for (const entry of movable) if (villageById.has(entry.relic.villageId)) apply(entry, entry.relic.villageId, 1);
    before.coverage = Array.from(coverage);
    before.covered = coveredCount;
    for (const entry of movable) if (villageById.has(entry.relic.villageId)) apply(entry, entry.relic.villageId, -1);
  }

  // The game never has more active relics than slots: more means the slots were read wrong.
  const activeNow = fixedActive.length + movable.length;
  const slotCount = Math.max(maxSlots, activeNow);
  if (slotCount > maxSlots) warnings.push(`You have ${activeNow} active relics but only ${maxSlots} relic slots were found, so ${activeNow} slots are assumed.`);
  const slots = Math.max(0, slotCount - fixedActive.length);
  const freeHosts = new Set(villages.map((village) => village.id).filter((id) => !occupied.has(id)));
  const placements = [];
  const place = (entry, hostId) => {
    apply(entry, hostId, 1);
    freeHosts.delete(hostId);
    pool.splice(pool.indexOf(entry), 1);
    placements.push({ entry, hostId });
  };
  const unplace = (placement) => {
    apply(placement.entry, placement.hostId, -1);
    freeHosts.add(placement.hostId);
    pool.push(placement.entry);
    placements.splice(placements.indexOf(placement), 1);
  };
  const tie = (entry, hostId) => [entry.relic.villageId === hostId ? 1 : 0, -Number(entry.relic.id), -Number(hostId)];
  // Identical free relics are interchangeable: try one of each.
  const candidates = () => {
    const seen = new Set();
    return pool
      .filter((entry) => entry.goal.length > 0)
      .sort((a, b) => Number(a.relic.id) - Number(b.relic.id))
      .filter((entry) => {
        if (entry.relic.villageId) return true;
        if (seen.has(entry.signature)) return false;
        seen.add(entry.signature);
        return true;
      });
  };
  const hostList = () => [...freeHosts].filter((id) => villageById.has(id));

  if (T === 0) warnings.push('No target villages: nothing to plan.');
  if (I === 0) warnings.push('No stat of this goal can be improved with your relics.');
  const canPlan = T > 0 && I > 0;

  // A pair's key: the plan's score with it, then less waste (goal % lost to the cap) on a tie. The waste
  // comes after the score, so a pair that only changes the waste never counts as better than the plan now.
  const totalKey = (entry, hostId) => {
    const { waste } = delta(entry, hostId);
    return [...vectorWithScratch(), -waste];
  };
  const coverageKey = (entry, hostId) => {
    const { newlyCovered, waste } = delta(entry, hostId);
    return [coveredCount + newlyCovered, ...vectorWithScratch(), -waste];
  };
  const currentKey = (withCoverage) => (withCoverage ? [coveredCount, ...currentVector()] : currentVector());

  let tried = 0;
  let since = now();
  const breathe = async () => {
    tried += 1;
    if (tried % CHECK_EVERY !== 0 || now() - since < PAUSE_AFTER_MS) return;
    await pause();
    since = now();
  };
  const progress = () => onProgress(`relic ${Math.min(placements.length + 1, slots)} of ${slots}`);

  // One step of Max total benefit (or Max coverage while it still reaches new villages).
  const bestStep = async (useCoverage) => {
    let best = null;
    const current = currentKey(useCoverage);
    for (const entry of candidates()) {
      for (const hostId of hostList()) {
        if (targetsInRange(hostId, entry.relic.range).length === 0) continue;
        await breathe();
        const key = useCoverage ? coverageKey(entry, hostId) : totalKey(entry, hostId);
        if (useCoverage ? key[0] <= current[0] : compareKeys(key, current) <= 0) continue;
        const full = [...key, ...tie(entry, hostId)];
        if (!best || compareKeys(full, best.key) > 0) best = { entry, hostId, key: full };
      }
    }
    return best;
  };

  const runTotal = async (useCoverage) => {
    while (placements.length < slots) {
      progress();
      const step = await bestStep(useCoverage);
      if (!step) break;
      place(step.entry, step.hostId);
    }
  };

  const swapPass = async (useCoverage) => {
    const keyFor = (entry, hostId) => (useCoverage ? coverageKey(entry, hostId) : totalKey(entry, hostId));
    for (let round = 0; round < MAX_SWAP_ROUNDS; round += 1) {
      onProgress(`trying swaps, round ${round + 1}`);
      let improved = false;
      for (const placement of [...placements]) {
        const { entry, hostId } = placement;
        unplace(placement);
        let best = { entry, hostId, key: keyFor(entry, hostId) };
        for (const host of hostList()) {
          if (host === hostId || targetsInRange(host, entry.relic.range).length === 0) continue;
          await breathe();
          const key = keyFor(entry, host);
          if (compareKeys(key, best.key) > 0) best = { entry, hostId: host, key };
        }
        for (const other of candidates()) {
          if (other === entry) continue;
          await breathe();
          const key = keyFor(other, hostId);
          if (compareKeys(key, best.key) > 0) best = { entry: other, hostId, key };
        }
        if (best.entry !== entry || best.hostId !== hostId) improved = true;
        place(best.entry, best.hostId);
      }
      if (!improved) break;
    }
  };

  const runGreedy = async () => {
    const done = new Set();
    while (placements.length < slots) {
      progress();
      // Focus: the target village one pair can raise the most.
      let focus = null;
      const nowByTarget = new Map();
      const nowFor = (t) => {
        if (!nowByTarget.has(t)) nowByTarget.set(t, villageCoverage(t));
        return nowByTarget.get(t);
      };
      for (const entry of candidates()) {
        for (const hostId of hostList()) {
          let pairKey = null;
          await breathe();
          for (const t of targetsInRange(hostId, entry.relic.range)) {
            if (done.has(t)) continue;
            const after = villageCoverage(t, entry, hostId);
            if (compareKeys(after, nowFor(t)) <= 0) continue;
            if (focus && compareKeys(after, focus.key.slice(0, after.length)) < 0) continue;
            pairKey ??= [...totalKey(entry, hostId), ...tie(entry, hostId)];
            const key = [...after, ...pairKey];
            if (!focus || compareKeys(key, focus.key) > 0) focus = { t, key };
          }
        }
      }
      if (!focus) break;
      // Fill it until no free pair raises it.
      while (placements.length < slots) {
        let best = null;
        const current = villageCoverage(focus.t);
        for (const entry of candidates()) {
          for (const hostId of hostList()) {
            if (!targetsInRange(hostId, entry.relic.range).includes(focus.t)) continue;
            await breathe();
            const after = villageCoverage(focus.t, entry, hostId);
            if (compareKeys(after, current) <= 0) continue;
            const key = [...after, ...totalKey(entry, hostId), ...tie(entry, hostId)];
            if (!best || compareKeys(key, best.key) > 0) best = { entry, hostId, key };
          }
        }
        if (!best) break;
        place(best.entry, best.hostId);
        progress();
      }
      done.add(focus.t);
    }
  };

  if (canPlan) {
    if (strategy === 'greedy') {
      pool.push(...movable);
      await runGreedy();
    } else {
      // Start from where your relics are today, so a relic moves only when that strictly helps.
      for (const entry of movable) {
        if (villageById.has(entry.relic.villageId) && freeHosts.has(entry.relic.villageId)) {
          pool.push(entry);
          place(entry, entry.relic.villageId);
        } else pool.push(entry);
      }
      if (strategy === 'coverage') await runTotal(true);
      await runTotal(false);
      await swapPass(strategy === 'coverage');
    }
  } else pool.push(...movable);

  // What each placement adds to the final plan, per item.
  const rows = placements.map((placement) => {
    const { entry, hostId } = placement;
    const covered = targetsInRange(hostId, entry.relic.range).length;
    const withIt = Array.from(coverage);
    apply(entry, hostId, -1);
    const gains = withIt.map((value, index) => value - coverage[index]);
    apply(entry, hostId, 1);
    const current = entry.relic.villageId;
    const replaced = movable.find((other) => other.relic.villageId === hostId && other !== entry && !placements.some((p) => p.entry === other && p.hostId === hostId));
    return {
      relic: entry.relic,
      buffs: entry.buffs,
      hostId,
      host: villageById.get(hostId),
      action: current === hostId ? 'keep' : current ? 'move' : 'equip',
      from: current && current !== hostId ? villageById.get(current) ?? { id: current } : null,
      replaces: replaced ? replaced.relic : null,
      covered,
      gains,
    };
  });
  const order = { keep: 0, move: 1, equip: 2 };
  rows.sort((a, b) => order[a.action] - order[b.action] || Number(a.relic.id) - Number(b.relic.id));
  const placedEntries = new Set(placements.map((placement) => placement.entry));

  // Each target village under the plan: its own relic and every buff it gets (capped), with the value
  // today for comparison. Only villages with a relic or a buff, now or planned, are listed.
  const ACTIVE = new Set(['equipped', 'locked', 'cooldown']);
  const known = ({ hostId }) => villageById.has(hostId);
  const nowActive = entries.filter((entry) => ACTIVE.has(entry.state)).map((entry) => ({ entry, hostId: entry.relic.villageId })).filter(known);
  const planActive = [...fixedActive.map((entry) => ({ entry, hostId: entry.relic.villageId })).filter(known), ...placements];
  const totalsOf = (list) => {
    const totals = new Map();
    for (const { entry, hostId } of list) {
      const host = villageById.get(hostId);
      const ids = targets.filter((village) => relicCovers(host, village, entry.relic.range)).map((village) => village.id);
      addBuffs(totals, entry.buffs, ids);
    }
    return totals;
  };
  const nowTotals = totalsOf(nowActive);
  const planTotals = totalsOf(planActive);
  const hosted = new Map();
  // Inactive relics give no buff, so the village list leaves them out.
  for (const entry of fixedActive) hosted.set(entry.relic.villageId, { relic: entry.relic, action: 'fixed' });
  for (const row of rows) hosted.set(row.hostId, { relic: row.relic, action: row.action });
  const removedFrom = new Map(movable.filter((entry) => !placedEntries.has(entry)).map((entry) => [entry.relic.villageId, entry.relic]));
  const statLabel = (id) => catalogue.get(id) ?? (String(id).startsWith('main:') ? String(id).slice(5) : `Stat ${id}`);

  // What each planned relic adds, per stat: the capped % it gives each target village in range, grouped
  // by value (a village already near the cap gets less than the relic's full value).
  for (const row of rows) {
    const host = villageById.get(row.hostId);
    const inRange = targets.filter((village) => relicCovers(host, village, row.relic.range));
    const own = new Map();
    for (const { id, value } of row.buffs) own.set(id, (own.get(id) ?? 0) + value);
    row.adds = [...own].map(([id, value]) => {
      const counts = new Map();
      for (const village of inRange) {
        const raw = planTotals.get(village.id)?.get(id) ?? 0;
        const added = Math.round((Math.min(raw, CAP) - Math.min(raw - value, CAP)) * 1000) / 1000;
        if (added > 0) counts.set(added, (counts.get(added) ?? 0) + 1);
      }
      const reach = [...counts].map(([added, villageCount]) => ({ added, villages: villageCount })).sort((a, b) => b.added - a.added);
      const capped = inRange.length - reach.reduce((sum, { villages: count }) => sum + count, 0);
      return { id, label: statLabel(id), value, goal: statIndex.has(id), reach, capped };
    }).sort((a, b) => Number(b.goal) - Number(a.goal) || b.value - a.value);
  }

  const villageRows = targets.map((village) => {
    const ids = new Set([...(nowTotals.get(village.id)?.keys() ?? []), ...(planTotals.get(village.id)?.keys() ?? [])]);
    const stats = [...ids].map((id) => ({
      id,
      label: statLabel(id),
      value: cappedTotal(planTotals, village.id, id, CAP),
      before: cappedTotal(nowTotals, village.id, id, CAP),
      goal: statIndex.has(id),
    })).filter((stat) => stat.value > 0 || stat.before > 0);
    stats.sort((a, b) => Number(b.goal) - Number(a.goal) || b.value - a.value || a.label.localeCompare(b.label));
    const host = hosted.get(village.id);
    return { village, relic: host?.relic ?? null, action: host?.action ?? null, removed: removedFrom.get(village.id) ?? null, stats };
  }).filter((row) => row.relic || row.removed || row.stats.length);
  villageRows.sort((a, b) => Number(Boolean(b.relic)) - Number(Boolean(a.relic)) || a.village.y - b.village.y || a.village.x - b.village.x);

  return {
    items: activeItems,
    rows,
    fixed: fixed.map((entry) => ({ relic: entry.relic, state: entry.state, captured: Boolean(entry.captured), host: villageById.get(entry.relic.villageId) ?? { id: entry.relic.villageId } })),
    removed: movable.filter((entry) => !placedEntries.has(entry)).map((entry) => ({ relic: entry.relic, host: villageById.get(entry.relic.villageId) ?? { id: entry.relic.villageId } })),
    noGoal: pool.filter((entry) => entry.goal.length === 0 && !entry.relic.villageId).map((entry) => entry.relic),
    trade: entries.filter((entry) => entry.state === 'trade').map((entry) => entry.relic),
    summary: {
      targets: T,
      before: { coverage: before.coverage, covered: before.covered },
      after: { coverage: Array.from(coverage), covered: coveredCount },
      maximum: activeItems.map((item) => CAP * item.statIds.length * T),
    },
    villages: villageRows,
    slots: { max: slotCount, fixed: fixedActive.length, planned: placements.length },
    warnings,
  };
}
