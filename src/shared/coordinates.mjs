const COORDINATE_PATTERN = /(\d{1,3})\|(\d{1,3})/;

export function parseCoordinates(text) {
  const match = String(text ?? '').match(COORDINATE_PATTERN);
  if (!match) return null;
  return { x: Number(match[1]), y: Number(match[2]), coord: `${match[1]}|${match[2]}` };
}

export function parseLastCoordinates(text) {
  const matches = [...String(text ?? '').matchAll(new RegExp(COORDINATE_PATTERN, 'g'))];
  const match = matches.at(-1);
  return match ? { x: Number(match[1]), y: Number(match[2]), coord: `${match[1]}|${match[2]}` } : null;
}

export function fieldDistance(from, to) {
  return Math.hypot(from.x - to.x, from.y - to.y);
}

// Unit speed from get_unit_info is minutes per field, already adjusted for world and unit speed.
export function travelMinutes(from, to, minutesPerField) {
  return fieldDistance(from, to) * minutesPerField;
}

export function formatDuration(minutes) {
  const totalSeconds = Math.round(minutes * 60);
  const hours = Math.floor(totalSeconds / 3600);
  const remainder = totalSeconds % 3600;
  return `${hours}:${String(Math.floor(remainder / 60)).padStart(2, '0')}:${String(remainder % 60).padStart(2, '0')}`;
}

// Every x|y in a text, in order and without repeats (for pasted lists).
export function parseCoordinateList(text) {
  const seen = new Set();
  const list = [];
  for (const match of String(text ?? '').matchAll(new RegExp(COORDINATE_PATTERN, 'g'))) {
    const coord = `${Number(match[1])}|${Number(match[2])}`;
    if (seen.has(coord)) continue;
    seen.add(coord);
    list.push({ x: Number(match[1]), y: Number(match[2]), coord });
  }
  return list;
}
