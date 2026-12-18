import { proposeNames } from '../src/scripts/village-renamer/naming.mjs';
import { createSampleSuggestions, loadSampleVillages } from './sample-villages.mjs';

const form = document.querySelector('#settings-form');
const rows = document.querySelector('#village-rows');
const error = document.querySelector('#error');
let villages = [];

function render() {
  const mode = form.elements.mode.value;
  document.querySelector('#single-settings').hidden = mode === 'unique';
  document.querySelector('#unique-settings').hidden = mode !== 'unique';
  rows.replaceChildren();
  error.hidden = true;

  try {
    const proposals = proposeNames(villages, {
      mode,
      name: document.querySelector('#village-name').value,
      names: document.querySelector('#name-list').value.split(/\r?\n/),
      numbered: document.querySelector('#prefix-numbers').checked,
      force: document.querySelector('#force-rename').checked,
    });
    for (const [index, village] of proposals.entries()) {
      const row = document.createElement('tr');
      const order = document.createElement('td');
      const current = document.createElement('td');
      const proposed = document.createElement('td');
      const action = document.createElement('td');
      const currentName = document.createElement('strong');
      const coordinates = document.createElement('span');
      order.textContent = String(index + 1).padStart(2, '0');
      currentName.textContent = village.name;
      coordinates.textContent = village.coordinates;
      current.append(currentName, coordinates);
      proposed.textContent = village.unassigned ? '-' : village.proposedName;
      action.textContent = village.unassigned ? 'Waiting for name' : village.name === village.proposedName ? (document.querySelector('#force-rename').checked ? 'Reapply' : 'Skip') : 'Rename';
      row.hidden = action.textContent === 'Skip' && !document.querySelector('#show-skipped').checked;
      row.append(order, current, proposed, action);
      rows.append(row);
    }
  } catch (problem) {
    error.textContent = problem.message;
    error.hidden = false;
  }
}

try {
  villages = await loadSampleVillages();
  document.querySelector('#name-list').value = createSampleSuggestions(villages).join('\n');
  document.querySelector('#sample-count').textContent = `${villages.length} villages`;
  document.querySelector('#count').textContent = `${villages.length} VILLAGES`;
  form.addEventListener('input', render);
  render();
} catch (problem) {
  document.querySelector('#sample-count').textContent = 'Unavailable';
  error.textContent = problem.message;
  error.hidden = false;
}