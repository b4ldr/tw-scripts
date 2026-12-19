import { mountGamePreview } from '../src/scripts/village-renamer/game-preview.mjs';
import { mountBulk } from '../src/scripts/village-renamer/bulk-ui.mjs';
import { extractVillages } from '../src/scripts/village-renamer/villages.mjs';
import { isTestHost } from './test-host.mjs';

const mockStateKey = 'village-renamer:mock-server:v1';

export function mountMockBulk(document, options = {}) {
  const window = document.defaultView;
  if (!isTestHost(document.location)) {
    throw new Error('The bulk test page is available only on localhost or the published test site.');
  }
  const state = new Map(extractVillages(document).map((village) => [village.id, village.name]));
  try {
    const saved = JSON.parse(window.sessionStorage.getItem(mockStateKey) || '[]');
    if (Array.isArray(saved)) {
      for (const entry of saved) {
        if (Array.isArray(entry) && state.has(entry[0]) && typeof entry[1] === 'string') state.set(entry[0], entry[1]);
      }
    }
  } catch {
    throw new Error('Could not read the simulated server state.');
  }
  for (const [id, name] of state) {
    const label = document.querySelector(`.quickedit-vn[data-id="${id}"] .quickedit-label`);
    const oldName = label.getAttribute('data-text');
    const suffix = label.textContent.startsWith(oldName) ? label.textContent.slice(oldName.length) : '';
    label.setAttribute('data-text', name);
    label.textContent = name + suffix;
  }
  document.querySelector('#mock-reset')?.addEventListener('click', () => {
    window.sessionStorage.removeItem(mockStateKey);
    window.location.reload();
  });
  const stateRows = document.querySelector('#mock-state');
  const outcome = document.querySelector('#mock-outcome');
  let requests = 0;
  function renderState() {
    stateRows.replaceChildren();
    for (const [id, name] of state) {
      const row = document.createElement('tr');
      const idCell = document.createElement('td');
      const nameCell = document.createElement('td');
      idCell.textContent = id;
      nameCell.textContent = name;
      row.append(idCell, nameCell);
      stateRows.append(row);
    }
  }
  renderState();
  const panel = mountGamePreview(document);
  const banner = document.querySelector('#mock-banner');
  if (banner) document.body.prepend(banner);
  const section = mountBulk(document, panel, {
    confirm: options.confirm || ((changes, { action = 'rename', force = false } = {}) => window.confirm(`Simulate ${action === 'restore' ? 'restoring' : 'renaming'} ${changes.length} villages?${force ? '\nMatching names will also be reapplied.' : ''}\n\nNo game villages will be changed.`)),
    getToken: () => 'local-mock-token',
    send: async (url, request) => {
      requests += 1;
      if (requests === 2 && outcome.value === 'network') throw new Error('Simulated network interruption');
      if (requests === 2 && outcome.value === 'server') return { ok: false, status: 500 };
      const id = new URL(url, document.location.origin).searchParams.get('village');
      const name = request.body.get('text');
      if (!state.has(id) || request.method !== 'POST' || typeof name !== 'string') return { ok: false, status: 400 };
      const updated = new Map(state);
      updated.set(id, name);
      window.sessionStorage.setItem(mockStateKey, JSON.stringify([...updated]));
      state.set(id, name);
      renderState();
      return { ok: true, json: async () => ({ response: { raw: name } }) };
    },
    ...(options.wait ? { wait: options.wait } : {}),
  });
  return { panel, section };
}