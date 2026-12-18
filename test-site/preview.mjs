import { proposeNames } from '../src/scripts/village-renamer/naming.mjs';

const villages = [
  { id: 1, name: 'Stonewatch', coordinates: '498|512' },
  { id: 2, name: 'Green Hollow', coordinates: '502|509' },
  { id: 3, name: 'Northgate', coordinates: '504|515' },
  { id: 4, name: 'Riverbend', coordinates: '511|508' },
  { id: 5, name: 'Old Keep', coordinates: '507|520' },
];

const form = document.querySelector('#settings-form');
const rows = document.querySelector('#village-rows');
const error = document.querySelector('#error');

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
    });
    for (const [index, village] of proposals.entries()) {
      const row = document.createElement('tr');
      const order = document.createElement('td');
      const current = document.createElement('td');
      const proposed = document.createElement('td');
      const currentName = document.createElement('strong');
      const coordinates = document.createElement('span');
      order.textContent = String(index + 1).padStart(2, '0');
      currentName.textContent = village.name;
      coordinates.textContent = village.coordinates;
      current.append(currentName, coordinates);
      proposed.textContent = village.proposedName;
      row.append(order, current, proposed);
      rows.append(row);
    }
  } catch (problem) {
    error.textContent = problem.message;
    error.hidden = false;
  }
}

form.addEventListener('input', render);
render();