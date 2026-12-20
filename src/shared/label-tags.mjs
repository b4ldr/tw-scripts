// Tags at the start of a command label, such as "[SNIPE] [DODGE] Ram, Village 1". Keeping them in the label
// stores them in the game itself, so they show on every device.
const LEADING_TAGS = /^\s*((?:\[[^\]]*\]\s*)+)/;

const clean = (tag) => String(tag ?? '').trim();

// "[SNIPE] [dodge] Ram" → ['SNIPE', 'dodge'].
export function labelTags(label) {
  const group = String(label ?? '').match(LEADING_TAGS)?.[1] ?? '';
  return [...group.matchAll(/\[([^\]]*)\]/g)].map((match) => clean(match[1])).filter(Boolean);
}

// Case-insensitive, and only among the leading tags.
export function hasTag(label, tag) {
  const wanted = clean(tag).toLowerCase();
  return Boolean(wanted) && labelTags(label).some((found) => found.toLowerCase() === wanted);
}

// The label with all leading tags removed.
export function stripTags(label) {
  return String(label ?? '').replace(LEADING_TAGS, '').trim();
}

// Adds "[TAG] " in front; unchanged if the label already has it.
export function addTag(label, tag) {
  const text = String(label ?? '').trim();
  if (!clean(tag) || hasTag(text, tag)) return text;
  return `[${clean(tag)}] ${text}`;
}

// Removes one leading tag and keeps the others.
export function removeTag(label, tag) {
  const wanted = clean(tag).toLowerCase();
  const kept = labelTags(label).filter((found) => found.toLowerCase() !== wanted);
  return [...kept.map((found) => `[${found}]`), stripTags(label)].filter(Boolean).join(' ');
}
