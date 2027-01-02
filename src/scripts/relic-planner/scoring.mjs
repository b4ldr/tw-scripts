import { RELIC_STAT_CAP } from '../../shared/relics.mjs';

// How two plans are compared. Each item has a coverage: the capped % its stats reach, summed over the
// target villages. Different units are never added together as raw %.
export const SCORINGS = [
  { id: 'balanced', label: 'Balanced' },
  { id: 'weights', label: 'Weights' },
  { id: 'strict', label: 'Strict priority' },
];

const EPSILON = 1e-9;
// Balanced: how fast an item's value in one village levels off (1 would be a straight line).
export const BALANCE_POWER = 0.65;

// The most an item could reach: every stat at the cap in every target village.
export function itemMaximum(item, targetCount) {
  return RELIC_STAT_CAP * item.statIds.length * targetCount;
}

// What an item's capped % in one village counts for. Balanced gives diminishing returns per village
// (`maximum` × (value / maximum)^0.65, where maximum is the item's cap in one village), so the first few %
// in a village count for more than topping up a village already near the cap. The others count it as it is.
export function itemUtility(value, maximum, scoring) {
  if (scoring !== 'balanced') return value;
  return maximum > 0 && value > 0 ? maximum * (value / maximum) ** BALANCE_POWER : 0;
}

// A score is a list of numbers compared from the first: higher is better.
// balanced: the items' fractions from lowest to highest (lift the weakest first), then in priority order.
//   Its coverage is summed through itemUtility village by village, so it is at most itemMaximum too.
// weights: the weighted sum of coverage.
// strict: coverage in priority order.
export function scoreVector(coverage, items, targetCount, scoring) {
  if (scoring === 'weights') return [items.reduce((sum, item, index) => sum + item.weight * coverage[index], 0)];
  if (scoring === 'strict') return Array.from(coverage);
  const fractions = items.map((item, index) => {
    const maximum = itemMaximum(item, targetCount);
    return maximum > 0 ? coverage[index] / maximum : 0;
  });
  return [...[...fractions].sort((a, b) => a - b), ...fractions];
}

// > 0 when `a` is better, < 0 when `b` is better, 0 when equal.
export function compareScores(a, b) {
  for (let index = 0; index < Math.max(a.length, b.length); index += 1) {
    const difference = (a[index] ?? 0) - (b[index] ?? 0);
    if (Math.abs(difference) > EPSILON) return difference;
  }
  return 0;
}
