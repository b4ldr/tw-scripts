// Distance bands: sorted upper limits split distances into colour-coded groups.
// Limits [10, 20] give three bands: up to 10, over 10 up to 20, and over 20.

export const MAX_BAND_LIMITS = 8;

// Parses "10, 20, 40" into [10, 20, 40]. Throws a short message when the list is unusable.
export function parseBandLimits(text) {
  const parts = String(text ?? '').split(/[\s,;]+/).filter(Boolean);
  if (parts.length === 0) throw new Error('Enter at least one limit.');
  if (parts.length > MAX_BAND_LIMITS) throw new Error(`Enter at most ${MAX_BAND_LIMITS} limits.`);
  const limits = parts.map(Number);
  if (limits.some((limit) => !Number.isFinite(limit) || limit <= 0)) throw new Error('Limits must be numbers above 0.');
  if (limits.some((limit, index) => index > 0 && limit <= limits[index - 1])) throw new Error('Limits must go up from left to right.');
  return limits;
}

export function isValidBandLimits(limits) {
  try {
    return Array.isArray(limits) && parseBandLimits(limits.join(',')).length === limits.length;
  } catch {
    return false;
  }
}

export function formatBandLimits(limits) {
  return limits.join(', ');
}

// Index of the band a distance falls in: 0 is the closest band, limits.length the furthest.
export function distanceBand(distance, limits) {
  const index = limits.findIndex((limit) => distance <= limit);
  return index === -1 ? limits.length : index;
}

// Light background colour along a green (0) to red (1) scale, readable with dark text.
export function gradientColor(position) {
  const clamped = Math.min(1, Math.max(0, Number(position) || 0));
  return `hsl(${Math.round(120 - 120 * clamped)}, 65%, 78%)`;
}

// Band colours spread evenly from green (closest band) to red (furthest).
export function bandColor(index, bandCount) {
  return gradientColor(bandCount > 1 ? index / (bandCount - 1) : 0);
}

// Where a distance sits between the closest (0) and furthest (1) of a set; 0 when they are equal.
export function relativePosition(distance, min, max) {
  return max > min ? (distance - min) / (max - min) : 0;
}

export function bandLabel(index, limits, unit = '') {
  const suffix = unit ? ` ${unit}` : '';
  if (limits.length === 0) return `Any${suffix}`;
  if (index === 0) return `Up to ${limits[0]}${suffix}`;
  if (index >= limits.length) return `Over ${limits.at(-1)}${suffix}`;
  return `${limits[index - 1]}–${limits[index]}${suffix}`;
}
