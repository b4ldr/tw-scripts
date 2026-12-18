import { proposeNames } from './naming.mjs';
import { extractVillages } from './villages.mjs';
import { mountTribalWarsDialog } from './tribal-wars-ui.mjs';

export function mountGamePreview(document) {
  if (document.getElementById('village-renamer-preview')) {
    throw new Error('Village Renamer is already open.');
  }
  const villages = extractVillages(document);
  const dialog = mountTribalWarsDialog(document, {
    title: 'VillageRenamer',
    content: `
    <style>
      #popup_box_VillageRenamer { box-sizing: border-box; width: min(920px, calc(100vw - 24px)); max-width: calc(100vw - 24px); }
      #village-renamer-preview { box-sizing: border-box; width: min(920px, calc(100vw - 24px)); max-width: calc(100vw - 24px); max-height: calc(100vh - 24px); max-height: calc(100dvh - 24px); padding: 16px; overflow: auto; border: 1px solid #9d8b69; border-radius: 4px; background: #f4e4bc; color: #281e14; font: 14px/1.4 sans-serif; }
      #village-renamer-preview.renamer-native-dialog { position: fixed; inset: 0; margin: auto; box-shadow: 0 8px 28px rgba(0, 0, 0, 0.3); }
      #village-renamer-preview.renamer-game-dialog { max-height: min(80vh, 720px); }
      #village-renamer-preview::backdrop { background: rgba(0, 0, 0, 0.5); }
      #village-renamer-preview h2 { margin: 0 0 8px; font-size: 18px; }
      #village-renamer-preview p { margin: 8px 0; }
      #village-renamer-preview label { display: block; margin: 8px 0; }
      #village-renamer-preview input[type=text], #village-renamer-preview textarea { display: block; box-sizing: border-box; max-width: 100%; width: 300px; margin-top: 4px; }
      #village-renamer-preview table { width: 100%; border-collapse: collapse; margin-top: 12px; text-align: left; }
      #village-renamer-preview th, #village-renamer-preview td { padding: 6px; border: 1px solid #c5b18a; overflow-wrap: anywhere; }
      #village-renamer-preview .renamer-table { max-height: min(35vh, 360px); overflow: auto; }
      #village-renamer-preview .renamer-table th { position: sticky; top: 0; background: #e6d3aa; }
      #village-renamer-preview [data-close] { position: sticky; top: 0; z-index: 1; float: right; width: 32px; height: 32px; padding: 0; border: 1px solid #9d8b69; border-radius: 2px; background: #f4e4bc; color: #281e14; font-size: 22px; line-height: 1; cursor: pointer; }
      #village-renamer-preview [hidden] { display: none; }
      #village-renamer-preview .renamer-error { color: #8d2418; font-weight: bold; }
    </style>
    <button type="button" class="btn" data-close aria-label="Close" title="Close">&times;</button>
    <h2 id="village-renamer-title">Village Renamer: preview</h2>
    <p>Current page only. No villages will be renamed.</p>
    <form>
      <label>Naming mode
        <select name="mode"><option value="same">Same name</option><option value="numbered">Numbered name</option><option value="unique">Unique names</option></select>
      </label>
      <label data-single>Village name <input type="text" name="name" value="Foobar" autocomplete="off"></label>
      <div data-unique hidden>
        <label>Names, one per line <textarea name="names" rows="5"></textarea></label>
        <label><input type="checkbox" name="numbered" checked> Add number prefix</label>
      </div>
      <label><input type="checkbox" name="force"> Force rename everything</label>
      <label><input type="checkbox" name="showSkipped"> Show skipped</label>
    </form>
    <p class="renamer-error" role="alert" hidden></p>
    <div class="renamer-table"><table><thead><tr><th>Current village</th><th>Proposed name</th><th>Action</th></tr></thead><tbody></tbody></table></div>
  `,
  });
  const panel = dialog.element;

  const form = panel.querySelector('form');
  const rows = panel.querySelector('tbody');
  const error = panel.querySelector('[role=alert]');
  const close = panel.querySelector('[data-close]');
  function render() {
    const mode = form.elements.mode.value;
    panel.querySelector('[data-single]').hidden = mode === 'unique';
    panel.querySelector('[data-unique]').hidden = mode !== 'unique';
    rows.replaceChildren();
    error.hidden = true;
    try {
      const proposals = proposeNames(villages, {
        mode,
        name: form.elements.name.value,
        names: form.elements.names.value.split(/\r?\n/),
        numbered: form.elements.numbered.checked,
        force: form.elements.force.checked,
      });
      for (const village of proposals) {
        const row = document.createElement('tr');
        const current = document.createElement('td');
        const proposed = document.createElement('td');
        const action = document.createElement('td');
        current.textContent = village.coordinates ? `${village.name} (${village.coordinates})` : village.name;
        proposed.textContent = village.unassigned ? '-' : village.proposedName;
        action.textContent = village.unassigned ? 'Waiting for name' : village.name === village.proposedName ? (form.elements.force.checked ? 'Reapply' : 'Skip') : 'Rename';
        row.hidden = action.textContent === 'Skip' && !form.elements.showSkipped.checked;
        row.append(current, proposed, action);
        rows.append(row);
      }
    } catch (problem) {
      error.textContent = problem.message;
      error.hidden = false;
    }
  }
  form.addEventListener('input', render);
  form.addEventListener('submit', (event) => event.preventDefault());
  close.addEventListener('click', () => dialog.close());
  if (!dialog.gameManaged) {
    panel.addEventListener('cancel', (event) => { if (close.disabled) event.preventDefault(); });
    panel.addEventListener('close', () => panel.remove());
  }
  render();
  return panel;
}
