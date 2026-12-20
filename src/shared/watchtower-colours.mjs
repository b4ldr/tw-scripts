// Whole-row colours for incoming attacks by watchtower size: green small, orange medium, red large, with a
// purple bar for a nobleman. Used by Watchtower Highlight and Incomings Dashboard.
export const WATCHTOWER_STYLE_ID = 'tw-watchtower-colours-style';
export const SIZE_ATTRIBUTE = 'data-watchtower-size';
export const NOBLE_ATTRIBUTE = 'data-watchtower-noble';
export const NOBLE_COLOR = '#6a1b9a';

// Each attack falls in exactly one category. Only the three sizes the watchtower reports are coloured.
export const WATCHTOWER_CATEGORIES = [
  { id: 'small', label: 'Small (1–1000 troops)', color: 'hsl(120, 65%, 78%)' },
  { id: 'medium', label: 'Medium (1000–5000 troops)', color: 'hsl(32, 95%, 72%)' },
  { id: 'large', label: 'Large (5000+ troops)', color: 'hsl(0, 75%, 74%)' },
  { id: 'pending', label: 'Not seen yet', color: null },
  { id: 'unknown', label: 'No watchtower intel', color: null },
];

// The game styles table cells itself; !important makes sure the colour wins (unverified in game).
const STYLES = `
  ${WATCHTOWER_CATEGORIES.filter((category) => category.color).map((category) => `tr[${SIZE_ATTRIBUTE}="${category.id}"] > td { background-color: ${category.color} !important; }`).join('\n  ')}
  tr[${NOBLE_ATTRIBUTE}] > td:first-child { box-shadow: inset 5px 0 0 ${NOBLE_COLOR}; }
`;

export function writeWatchtowerStyles(document) {
  if (document.getElementById(WATCHTOWER_STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = WATCHTOWER_STYLE_ID;
  style.textContent = STYLES;
  (document.head ?? document.body).append(style);
}

export function watchtowerCategory(watchtower) {
  return watchtower.size ?? (watchtower.pending ? 'pending' : 'unknown');
}

// Marks each attack row with its category (and nobleman, if any) and counts them. Support and other
// commands are left alone. Marks from an earlier run on the same table are cleared first.
export function applyWatchtowerColours(document, table, commands) {
  writeWatchtowerStyles(document);
  for (const row of table?.querySelectorAll(`tr[${SIZE_ATTRIBUTE}], tr[${NOBLE_ATTRIBUTE}]`) ?? []) {
    row.removeAttribute(SIZE_ATTRIBUTE);
    row.removeAttribute(NOBLE_ATTRIBUTE);
  }
  const counts = Object.fromEntries(WATCHTOWER_CATEGORIES.map((category) => [category.id, 0]));
  let nobles = 0;
  for (const command of commands) {
    if (command.kind !== 'attack') continue;
    const category = watchtowerCategory(command.watchtower);
    counts[category] += 1;
    command.row.setAttribute(SIZE_ATTRIBUTE, category);
    if (command.watchtower.noble) {
      command.row.setAttribute(NOBLE_ATTRIBUTE, '');
      nobles += 1;
    }
  }
  const attacks = Object.values(counts).reduce((sum, count) => sum + count, 0);
  return { counts, nobles, attacks };
}
