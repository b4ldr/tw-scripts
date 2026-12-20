import { escapeHtml } from '../../shared/tribal-wars-ui.mjs';

export const PANEL_ID = 'watchtower-highlight';
const STYLE_ID = 'watchtower-highlight-style';
export const SIZE_ATTRIBUTE = 'data-watchtower-size';
export const NOBLE_ATTRIBUTE = 'data-watchtower-noble';

// Each attack falls in exactly one category. Only the three sizes the watchtower reports are coloured.
export const CATEGORIES = [
  { id: 'small', label: 'Small (1–1000 troops)', color: 'hsl(120, 65%, 78%)' },
  { id: 'medium', label: 'Medium (1000–5000 troops)', color: 'hsl(32, 95%, 72%)' },
  { id: 'large', label: 'Large (5000+ troops)', color: 'hsl(0, 75%, 74%)' },
  { id: 'pending', label: 'Not seen yet', color: null },
  { id: 'unknown', label: 'No watchtower intel', color: null },
];
const NOBLE_COLOR = '#6a1b9a';

// The game styles table cells itself; !important makes sure the colour wins (unverified in game).
const STYLES = `
  ${CATEGORIES.filter((category) => category.color).map((category) => `tr[${SIZE_ATTRIBUTE}="${category.id}"] > td { background-color: ${category.color} !important; }`).join('\n  ')}
  tr[${NOBLE_ATTRIBUTE}] > td:first-child { box-shadow: inset 5px 0 0 ${NOBLE_COLOR}; }
  #${PANEL_ID} { margin: 8px 0; padding: 6px 10px; border: 1px solid #9d8b69; background: #f4e4bc; color: #281e14; }
  #${PANEL_ID} p { margin: 4px 0; }
  #${PANEL_ID} ul { display: flex; flex-wrap: wrap; gap: 4px 8px; margin: 4px 0; padding: 0; list-style: none; }
  #${PANEL_ID} li { padding: 2px 8px; border: 1px solid #9d8b69; border-radius: 3px; }
  #${PANEL_ID} li.watchtower-highlight-noble { box-shadow: inset 5px 0 0 ${NOBLE_COLOR}; padding-left: 12px; }
`;

function writeStyles(document) {
  if (document.getElementById(STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = STYLES;
  (document.head ?? document.body).append(style);
}

export function attackCategory(watchtower) {
  return watchtower.size ?? (watchtower.pending ? 'pending' : 'unknown');
}

// Marks each attack row with its category (and nobleman, if any) and counts them. Support and other
// commands are left alone. Marks from an earlier run on the same table are cleared first.
export function applyHighlights(document, table, commands) {
  writeStyles(document);
  for (const row of table?.querySelectorAll(`tr[${SIZE_ATTRIBUTE}], tr[${NOBLE_ATTRIBUTE}]`) ?? []) {
    row.removeAttribute(SIZE_ATTRIBUTE);
    row.removeAttribute(NOBLE_ATTRIBUTE);
  }
  const counts = Object.fromEntries(CATEGORIES.map((category) => [category.id, 0]));
  let nobles = 0;
  for (const command of commands) {
    if (command.kind !== 'attack') continue;
    const category = attackCategory(command.watchtower);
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

function legendHtml({ counts, nobles }) {
  const items = CATEGORIES.map(({ id, label, color }) => `<li data-category="${id}"${color ? ` style="background-color: ${color}"` : ''}>${escapeHtml(label)}: <strong>${counts[id]}</strong></li>`);
  if (nobles > 0) items.push(`<li class="watchtower-highlight-noble" data-category="noble">Nobleman: <strong>${nobles}</strong></li>`);
  return items.join('');
}

const plural = (count, one, many) => `${count} ${count === 1 ? one : many}`;

function noteText({ counts, attacks }) {
  if (attacks === 0) return 'No incoming attacks on this page.';
  if (counts.small + counts.medium + counts.large + counts.pending === 0) return 'No watchtower intel on this page. Is this a watchtower world, and are your villages in watchtower range?';
  if (counts.pending > 0) return 'Attacks not seen yet change colour once a watchtower sees them: reload the page and run the script again.';
  return '';
}

// Colours the attack rows and shows a legend with counts above the incoming form. The panel sits outside
// the game's form, so nothing in it can submit Ignore, Label or Request support.
export function mountHighlightPanel(document, { table, commands }) {
  if (!table) throw new Error('The incoming commands table was not found.');
  const result = applyHighlights(document, table, commands);
  document.getElementById(PANEL_ID)?.remove();
  const panel = document.createElement('div');
  panel.id = PANEL_ID;
  const note = noteText(result);
  panel.innerHTML = `
    <p><strong>Watchtower highlight</strong>: ${escapeHtml(plural(result.attacks, 'incoming attack', 'incoming attacks'))} on this page.</p>
    <ul data-legend aria-label="Colour legend">${legendHtml(result)}</ul>
    ${note ? `<p data-note>${escapeHtml(note)}</p>` : ''}`;
  (table.closest('form') ?? table).before(panel);
  return { panel, ...result };
}
