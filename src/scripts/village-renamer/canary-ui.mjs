import { extractVillages } from './villages.mjs';
import { proposeNames } from './naming.mjs';
import { renameCanary } from './rename-canary.mjs';
import { notifyTribalWarsUI } from './tribal-wars-ui.mjs';

export function mountCanary(document, panel, { getToken, send, confirm }) {
  const villages = extractVillages(document);
  const pageUrl = document.location.href;
  const form = panel.querySelector('form');
  const close = panel.querySelector('[data-close]');
  const section = document.createElement('section');
  section.innerHTML = `
    <h3>Single-village test</h3>
    <label>Village to rename <select data-village><option value="">Select a village</option></select></label>
    <button type="button" class="btn" data-rename>Rename selected village</button>
    <p data-result role="status" aria-live="polite"></p>
  `;
  panel.querySelector('h2').textContent = 'Village Renamer: single-village test';
  panel.querySelector('h2 + p').textContent = 'Current page only. One selected village can be renamed after confirmation.';
  panel.append(section);
  const select = section.querySelector('[data-village]');
  const button = section.querySelector('[data-rename]');
  const status = section.querySelector('[data-result]');
  for (const village of villages) {
    const option = document.createElement('option');
    option.value = village.id;
    option.textContent = `${village.name}${village.coordinates ? ` (${village.coordinates})` : ''} [${village.id}]`;
    select.append(option);
  }

  button.addEventListener('click', async () => {
    button.disabled = true;
    select.disabled = true;
    close.disabled = true;
    for (const control of form.elements) control.disabled = true;
    let attempted = false;
    status.textContent = '';
    try {
      if (document.location.href !== pageUrl) throw new Error('The page changed. Reload the page before continuing.');
      const current = extractVillages(document);
      if (JSON.stringify(current) !== JSON.stringify(villages)) throw new Error('The village list changed. Reload the page before continuing.');
      const force = form.elements.force.checked;
      const proposals = proposeNames(villages, {
        mode: form.elements.mode.value,
        name: form.elements.name.value,
        names: form.elements.names.value.split(/\r?\n/),
        numbered: form.elements.numbered.checked,
        force,
      });
      const selected = proposals.find((village) => village.id === select.value);
      if (!selected) throw new Error('Select one village to rename.');
      const result = await renameCanary({
        village: selected,
        force,
        confirm,
        validate: (village) => {
          if (form.elements.force.checked !== force) throw new Error('The preview changed. Review it before continuing.');
          if (document.location.href !== pageUrl) throw new Error('The page changed. Reload the page before continuing.');
          if (JSON.stringify(extractVillages(document)) !== JSON.stringify(villages)) throw new Error('The village list changed. Reload the page before continuing.');
          const element = document.querySelector(`.quickedit-vn[data-id="${village.id}"]`);
          const limit = Number(element?.getAttribute('data-length'));
          if (!Number.isSafeInteger(limit) || limit < 1) throw new Error('Village name length limit is unavailable.');
          if (village.proposedName.length > limit) throw new Error(`The proposed name exceeds the displayed limit of ${limit} characters.`);
        },
        getToken,
        send: (...args) => { attempted = true; return send(...args); },
      });
      if (result.status === 'cancelled') status.textContent = 'Cancelled. No request was sent.';
      if (result.status === 'unchanged') status.textContent = 'The selected village already has this name.';
      if (result.status === 'unassigned') status.textContent = 'The selected village is waiting for a name.';
      if (result.status === 'renamed') {
        status.textContent = `Confirmed: ${selected.name} -> ${selected.proposedName} [${selected.id}]. Reload to verify.`;
        notifyTribalWarsUI(document, 'success', status.textContent);
      }
    } catch (error) {
      status.textContent = error.message;
      notifyTribalWarsUI(document, 'error', error.message);
    } finally {
      close.disabled = false;
      if (!attempted) {
        button.disabled = false;
        select.disabled = false;
        for (const control of form.elements) control.disabled = false;
      }
    }
  });
  return section;
}
