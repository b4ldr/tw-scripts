const fixtureUrl = new URL('../test/fixtures/village-renamer/village_names.txt', import.meta.url);

export function parseSampleVillages(text) {
  return text.split(/\r?\n/).map((name) => name.trim()).filter(Boolean).map((name, index) => {
    const x = 400 + index % 100;
    const y = 400 + Math.floor(index / 100);
    return { id: String(100000 + index), name, coordinates: `${x}|${y}`, continent: `K${Math.floor(y / 100)}${Math.floor(x / 100)}` };
  });
}

export async function loadSampleVillages(fetcher = fetch) {
  const response = await fetcher(fixtureUrl);
  if (!response.ok) throw new Error('Could not load the sample village names.');
  const villages = parseSampleVillages(await response.text());
  if (!villages.length) throw new Error('The sample village list is empty.');
  return villages;
}

export function createSampleSuggestions(villages) {
  const suggestions = [];
  const used = new Set();
  for (const village of villages) {
    const name = village.name.replace(/^\d{4,} /, '');
    const key = name.toLocaleLowerCase();
    if (name.length <= 27 && !used.has(key)) {
      suggestions.push(name);
      used.add(key);
    }
  }
  let index = 1;
  while (suggestions.length < villages.length) {
    const name = `Sample ${String(index++).padStart(4, '0')}`;
    if (!used.has(name.toLocaleLowerCase())) {
      suggestions.push(name);
      used.add(name.toLocaleLowerCase());
    }
  }
  return suggestions;
}

export function renderSampleOverview(document, container, villages) {
  const rows = document.createDocumentFragment();
  for (const village of villages) {
    const row = document.createElement('tr');
    const cell = document.createElement('td');
    const edit = document.createElement('span');
    const label = document.createElement('span');
    edit.className = 'quickedit-vn';
    edit.setAttribute('data-id', village.id);
    edit.setAttribute('data-length', '32');
    label.className = 'quickedit-label';
    label.setAttribute('data-text', village.name);
    label.textContent = `${village.name} (${village.coordinates}) ${village.continent}`;
    edit.append(label);
    cell.append(edit);
    row.append(cell);
    rows.append(row);
  }
  container.replaceChildren(rows);
}