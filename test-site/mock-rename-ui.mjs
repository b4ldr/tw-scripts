import { proposeNames } from '../src/scripts/village-renamer/naming.mjs';
import { extractVillages } from '../src/scripts/village-renamer/villages.mjs';
import { renameVillage } from '../src/scripts/village-renamer/rename.mjs';
import { applyRenames } from '../src/scripts/village-renamer/rename-workflow.mjs';

export function mountMockRename(document, panel) {
  const form = panel.querySelector('form');
  const close = panel.querySelector('[data-close]');
  const mock = document.createElement('section');
  mock.innerHTML = `
    <h3>Mock rename test</h3>
    <label>Simulated outcome
      <select data-outcome><option value="success">Success</option><option value="server">Server failure on second village</option><option value="network">Network interruption on second village</option></select>
    </label>
    <button type="button" data-apply>Test rename</button>
    <p data-result role="status" aria-live="polite"></p>
    <ul data-results></ul>
  `;
  panel.append(mock);
  const apply = mock.querySelector('[data-apply]');
  const outcome = mock.querySelector('[data-outcome]');
  const message = mock.querySelector('[data-result]');
  const list = mock.querySelector('[data-results]');

  apply.addEventListener('click', async () => {
    apply.disabled = true;
    outcome.disabled = true;
    close.disabled = true;
    for (const control of form.elements) control.disabled = true;
    list.replaceChildren();
    message.textContent = '';
    let finished = false;
    try {
      const villages = extractVillages(document);
      const proposals = proposeNames(villages, {
        mode: form.elements.mode.value,
        name: form.elements.name.value,
        names: form.elements.names.value.split(/\r?\n/),
        numbered: form.elements.numbered.checked,
        force: form.elements.force.checked,
      });
      let requests = 0;
      const send = async (url, options) => {
        requests += 1;
        if (requests === 2 && outcome.value === 'network') throw new Error('Simulated network interruption');
        if (requests === 2 && outcome.value === 'server') return { ok: false, status: 500 };
        const id = new URL(url, 'https://example.test').searchParams.get('village');
        const label = document.querySelector(`.quickedit-vn[data-id="${id}"] .quickedit-label`);
        const name = options.body.get('text');
        const village = villages.find((entry) => entry.id === id);
        label.setAttribute('data-text', name);
        label.textContent = village.coordinates ? `${name} (${village.coordinates})` : name;
        return { ok: true, json: async () => ({ response: { raw: name } }) };
      };
      const result = await applyRenames({
        proposals,
        force: form.elements.force.checked,
        confirm: (changes) => document.defaultView.confirm(`Simulate ${changes.length} renames?\n\n${changes.map((village) => `${village.name} -> ${village.proposedName}`).join('\n')}`),
        rename: (village) => renameVillage({ id: village.id, name: village.proposedName, token: 'mock-token', send }),
      });
      if (result.status === 'cancelled') message.textContent = 'Simulation cancelled. No villages changed.';
      const waiting = proposals.filter((village) => village.unassigned).length;
      const waitingMessage = `${waiting} ${waiting === 1 ? 'village is' : 'villages are'} waiting for a name.`;
      if (result.status === 'unchanged') message.textContent = waiting ? `No available names. ${waitingMessage}` : 'No names need changing.';
      if (result.status === 'completed') message.textContent = `Simulation complete. These changes exist only on this mock page.${waiting ? ` ${waitingMessage}` : ''}`;
      if (result.status === 'interrupted') message.textContent = 'Simulation stopped. Verify the unconfirmed village before retrying; later villages were not attempted.';
      for (const entry of result.results) {
        const item = document.createElement('li');
        item.textContent = `${entry.name} -> ${entry.proposedName}: ${entry.status}${entry.error ? ` (${entry.error})` : ''}`;
        list.append(item);
      }
      finished = result.status === 'completed' || result.status === 'interrupted';
    } catch (error) {
      message.textContent = error.message;
    } finally {
      close.disabled = false;
      if (!finished) {
        apply.disabled = false;
        outcome.disabled = false;
        for (const control of form.elements) control.disabled = false;
      }
    }
  });
  return mock;
}