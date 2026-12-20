// Changes to the saved incoming overview (test/fixtures/watchtower-highlight/incomings.html) for mock pages:
// it has only small attacks, attacks the watchtower has not seen yet and ram labels, so these add the rest.

// Positions among the command rows (0-based).
export const EXAMPLE_ROWS = { medium: [4, 5, 6], large: [7, 8, 9], noble: 8, train: [10, 11, 12, 13] };
const EXAMPLE_TITLES = { medium: 'Medium attack (1000-5000 troops)', large: 'Large attack (5000+ troops)' };
// Milliseconds after the first noble at which each noble of the example train lands.
export const TRAIN_OFFSETS_MS = [0, 80, 250, 900];

const commandRows = (document) => [...document.querySelectorAll('#incomings_table tr')].filter((row) => row.querySelector('.quickedit[data-id]'));

function icon(document, image, path, title) {
  const span = document.createElement('span');
  span.className = 'tooltip';
  span.title = title;
  const element = document.createElement('img');
  element.src = image.src.replace(/\/graphic\/.+$/, `/graphic/${path}.webp`);
  element.alt = '';
  span.append(element);
  return span;
}

// Swaps the command icon of a few rows for a watchtower size icon, as the game shows once a watchtower has seen them.
export function addExampleSizes(document) {
  const rows = commandRows(document);
  for (const size of ['medium', 'large']) {
    for (const index of EXAMPLE_ROWS[size]) {
      const container = rows[index]?.querySelector('.icon-container');
      const image = container?.querySelector('img[src*="/command/"]');
      if (!image) continue;
      container.replaceChildren(icon(document, image, `command/attack_${size}`, EXAMPLE_TITLES[size]));
      if (index === EXAMPLE_ROWS.noble) container.append(icon(document, image, 'command/snob', 'Contains Nobleman'));
    }
  }
}

// Turns four rows into a noble train: labelled "Noble", all on the first row's village, landing
// TRAIN_OFFSETS_MS apart.
export function addExampleNobleTrain(document) {
  const rows = EXAMPLE_ROWS.train.map((index) => commandRows(document)[index]).filter(Boolean);
  if (rows.length < 2) return;
  const [first] = rows;
  const arrival = first.cells[5].innerHTML;
  for (const [position, row] of rows.entries()) {
    row.cells[1].innerHTML = first.cells[1].innerHTML;
    const ms = (Number(arrival.match(/>(\d{3})</)?.[1] ?? 0) + TRAIN_OFFSETS_MS[position]);
    const carry = Math.floor(ms / 1000);
    row.cells[5].innerHTML = arrival.replace(/(\d{2}):(\d{2}):(\d{2}):(<span[^>]*>)\d{3}</, (_, h, m, s, span) => {
      const total = Number(h) * 3600 + Number(m) * 60 + Number(s) + carry;
      const pad = (value) => String(value).padStart(2, '0');
      return `${pad(Math.floor(total / 3600) % 24)}:${pad(Math.floor(total / 60) % 60)}:${pad(total % 60)}:${span}${String(ms % 1000).padStart(3, '0')}<`;
    });
    row.querySelector('.timer').textContent = first.querySelector('.timer').textContent;
    row.querySelector('.quickedit-label').textContent = `Noble ${position + 1}/${rows.length}`;
    const image = row.querySelector('.icon-container img');
    const labelIcon = row.querySelector('.icon-container img[src*="/unit/tiny/"]');
    if (labelIcon) labelIcon.src = labelIcon.src.replace(/\/unit\/tiny\/[a-z_]+\./, '/unit/tiny/snob.');
    else if (image) row.querySelector('.icon-container').append(icon(document, image, 'unit/tiny/snob', ''));
  }
}

// Tags a few labels as if the player had tagged them earlier: two nobles of the train [SNIPE], one attack
// [DODGE] and one [SUPPORT].
export const EXAMPLE_TAGS = { 10: 'SNIPE', 11: 'SNIPE', 7: 'DODGE', 20: 'SUPPORT' };
export function addExampleTags(document) {
  const rows = commandRows(document);
  for (const [index, tag] of Object.entries(EXAMPLE_TAGS)) {
    const label = rows[index]?.querySelector('.quickedit-label');
    if (label) label.textContent = `[${tag}] ${label.textContent.trim()}`;
  }
}
