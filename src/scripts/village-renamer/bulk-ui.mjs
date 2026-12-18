import { extractVillages } from './villages.mjs';
import { proposeNames } from './naming.mjs';
import { renameVillage } from './rename.mjs';
import { applyRenames } from './rename-workflow.mjs';
import { createBackupStore } from './backup-store.mjs';
import { prepareRestore } from './restore-preview.mjs';
import { notifyTribalWarsUI } from './tribal-wars-ui.mjs';

export function mountBulk(document, panel, { confirm, confirmDelete = (record) => document.defaultView.confirm(`Delete backup “${record.name || record.createdAt}”?`), getToken, send, getStorage = () => document.defaultView.localStorage, wait = () => new Promise((resolve) => setTimeout(resolve, 1000)) }) {
  const villages = extractVillages(document);
  const pageUrl = document.location.href;
  const form = panel.querySelector('form');
  const close = panel.querySelector('[data-close]');
  const section = document.createElement('section');
  section.innerHTML = `
    <h3>Rename current page</h3>
    <p>Review the preview before confirming. Saving names locally is optional. Other pages are not included.</p>
    <label>Backup name (optional) <input type="text" data-backup-name maxlength="60" autocomplete="off"></label>
    <button type="button" class="btn" data-backup>Save names locally</button>
    <button type="button" class="btn" data-apply>Rename villages</button>
    <button type="button" class="btn" data-stop disabled>Stop after current request</button>
    <p data-result role="status" aria-live="polite"></p>
    <ul data-results></ul>
    <label>Saved backups <select data-backup-list></select></label>
    <button type="button" class="btn" data-delete-backup disabled>Delete selected backup</button>
    <button type="button" class="btn" data-preview-restore>Preview restore</button>
    <div data-restore-preview hidden>
      <h4>Restore preview</h4>
      <table><thead><tr><th>Current village</th><th>Restore name</th></tr></thead><tbody></tbody></table>
      <button type="button" class="btn" data-restore>Restore names</button>
    </div>
  `;
  panel.querySelector('h2').textContent = 'Village Renamer: bulk rename';
  panel.querySelector('h2 + p').textContent = 'Current page only. Names change after confirmation.';
  panel.append(section);
  const backup = section.querySelector('[data-backup]');
  const backupName = section.querySelector('[data-backup-name]');
  const apply = section.querySelector('[data-apply]');
  const stop = section.querySelector('[data-stop]');
  const status = section.querySelector('[data-result]');
  const list = section.querySelector('[data-results]');
  const backupList = section.querySelector('[data-backup-list]');
  const deleteBackup = section.querySelector('[data-delete-backup]');
  const previewRestore = section.querySelector('[data-preview-restore]');
  const restorePreview = section.querySelector('[data-restore-preview]');
  const restoreButton = section.querySelector('[data-restore]');
  const restoreRows = restorePreview.querySelector('tbody');
  let restorePlan = null;
  let stopping = false;

  const getStore = () => createBackupStore(getStorage(), document.location.origin);

  function refreshBackups(selectedKey = backupList.value) {
    const backups = getStore().list();
    backupList.replaceChildren();
    if (backups.length === 0) {
      const option = document.createElement('option');
      option.value = '';
      option.textContent = 'No saved backups';
      backupList.append(option);
    }
    backupList.disabled = backups.length === 0;
    deleteBackup.disabled = backups.length === 0;
    for (const record of backups) {
      const option = document.createElement('option');
      option.value = record.key;
      option.textContent = record.name ? `${record.name} — ${record.createdAt}` : record.createdAt;
      backupList.append(option);
    }
    if (backups.length) backupList.value = backups.some((record) => record.key === selectedKey) ? selectedKey : backups[0].key;
  }

  try {
    refreshBackups();
  } catch {
    backupList.disabled = true;
    deleteBackup.disabled = true;
    status.textContent = 'Local storage is unavailable.';
  }

  function verifyPage() {
    if (document.location.href !== pageUrl) throw new Error('The page changed. Reload before continuing.');
    if (JSON.stringify(extractVillages(document)) !== JSON.stringify(villages)) throw new Error('The village list changed. Reload before continuing.');
  }

  function validateLengths(proposals, force = false) {
    for (const village of proposals.filter((entry) => !entry.unassigned && (force || entry.name !== entry.proposedName))) {
      const element = document.querySelector(`.quickedit-vn[data-id="${village.id}"]`);
      const limit = Number(element?.getAttribute('data-length'));
      if (!Number.isSafeInteger(limit) || limit < 1) throw new Error(`Name length limit is unavailable for village ${village.id}.`);
      if (village.proposedName.length > limit) throw new Error(`The proposed name for village ${village.id} exceeds ${limit} characters.`);
    }
  }

  function snapshot() {
    verifyPage();
    const proposals = proposeNames(villages, {
      mode: form.elements.mode.value,
      name: form.elements.name.value,
      names: form.elements.names.value.split(/\r?\n/),
      numbered: form.elements.numbered.checked,
      force: form.elements.force.checked,
    });
    validateLengths(proposals, form.elements.force.checked);
    return proposals;
  }

  function verify(expected, force) {
    if (form.elements.force.checked !== force || JSON.stringify(snapshot()) !== JSON.stringify(expected)) throw new Error('The preview changed. Review it before continuing.');
  }

  form.addEventListener('input', () => {
    status.textContent = '';
  });
  backupList.addEventListener('change', () => {
    restorePlan = null;
    restorePreview.hidden = true;
  });
  deleteBackup.addEventListener('click', () => {
    try {
      const store = getStore();
      const record = store.get(backupList.value);
      if (!record) throw new Error('Select an available backup to delete.');
      if (!confirmDelete(record)) return;
      if (!store.delete(record.key)) throw new Error('The selected backup is no longer available.');
      refreshBackups();
      restorePlan = null;
      restorePreview.hidden = true;
      status.textContent = `Backup “${record.name || record.createdAt}” deleted.`;
      notifyTribalWarsUI(document, 'success', status.textContent);
    } catch (error) {
      status.textContent = error.message;
      notifyTribalWarsUI(document, 'error', error.message);
    }
  });
  backup.addEventListener('click', () => {
    try {
      verifyPage();
      const name = backupName.value.trim();
      const key = getStore().save(villages, name);
      refreshBackups(key);
      backupName.value = '';
      restorePlan = null;
      restorePreview.hidden = true;
      status.textContent = name ? `Backup “${name}” saved locally.` : 'Names saved locally.';
      notifyTribalWarsUI(document, 'success', status.textContent);
    } catch (error) {
      status.textContent = error.message;
      notifyTribalWarsUI(document, 'error', error.message);
    }
  });
  stop.addEventListener('click', () => { stopping = true; stop.disabled = true; status.textContent = 'Stopping after the current request.'; });
  previewRestore.addEventListener('click', () => {
    restorePlan = null;
    restorePreview.hidden = true;
    restoreRows.replaceChildren();
    try {
      verifyPage();
      const record = getStore().get(backupList.value);
      if (!record) throw new Error('Select an available backup.');
      const proposals = prepareRestore(villages, record.villages);
      validateLengths(proposals);
      restorePlan = { key: record.key, record: JSON.stringify(record), proposals };
      for (const village of proposals) {
        const row = document.createElement('tr');
        const current = document.createElement('td');
        const restored = document.createElement('td');
        current.textContent = `${village.name} [${village.id}]`;
        restored.textContent = village.proposedName;
        row.append(current, restored);
        restoreRows.append(row);
      }
      restorePreview.hidden = false;
      status.textContent = 'Review the restore preview before confirming.';
    } catch (error) {
      status.textContent = error.message;
      notifyTribalWarsUI(document, 'error', error.message);
    }
  });
  apply.addEventListener('click', async () => {
    backup.disabled = true;
    apply.disabled = true;
    previewRestore.disabled = true;
    restoreButton.disabled = true;
    backupList.disabled = true;
    deleteBackup.disabled = true;
    backupName.disabled = true;
    close.disabled = true;
    for (const control of form.elements) control.disabled = true;
    let attempted = false;
    stopping = false;
    list.replaceChildren();
    try {
      const force = form.elements.force.checked;
      const expected = snapshot();
      verify(expected, force);
      const totalChanges = expected.filter((village) => !village.unassigned && (force || village.name !== village.proposedName)).length;
      const waiting = expected.filter((village) => village.unassigned).length;
      const waitingMessage = `${waiting} ${waiting === 1 ? 'village is' : 'villages are'} waiting for a name.`;
      let completed = 0;
      const result = await applyRenames({
        proposals: expected,
        force,
        confirm: (changes) => {
          const accepted = confirm(changes, { action: 'rename', force });
          if (accepted) {
            verify(expected, force);
            stop.disabled = false;
          }
          return accepted;
        },
        shouldStop: () => stopping,
        rename: async (village) => {
          verify(expected, force);
          status.textContent = `Renaming ${village.name} [${village.id}]...`;
          await renameVillage({
            id: village.id,
            name: village.proposedName,
            token: getToken(),
            send: (...args) => { attempted = true; return send(...args); },
          });
          completed += 1;
          if (completed < totalChanges && !stopping) await wait();
        },
      });
      if (result.status === 'cancelled') status.textContent = 'Cancelled. No request was sent.';
      if (result.status === 'unchanged') status.textContent = waiting ? `No available names. ${waitingMessage}` : 'No names need changing.';
      if (result.status === 'completed') {
        status.textContent = `All requests confirmed. Reload and verify the villages.${waiting ? ` ${waitingMessage}` : ''}`;
        notifyTribalWarsUI(document, 'success', status.textContent);
      }
      if (result.status === 'interrupted') status.textContent = 'Stopped on an unconfirmed result. Verify it before retrying; pending villages were not attempted.';
      if (result.status === 'stopped') status.textContent = 'Stopped. Pending villages were not attempted; reload and verify.';
      for (const village of result.results) {
        const item = document.createElement('li');
        item.textContent = `${village.name} -> ${village.proposedName} [${village.id}]: ${village.status}${village.error ? ` (${village.error})` : ''}`;
        list.append(item);
      }
    } catch (error) {
      status.textContent = error.message;
      notifyTribalWarsUI(document, 'error', error.message);
    } finally {
      stop.disabled = true;
      close.disabled = false;
      if (!attempted) {
        backup.disabled = false;
        backupName.disabled = false;
        apply.disabled = false;
        previewRestore.disabled = false;
        restoreButton.disabled = false;
        backupList.disabled = !backupList.value;
        deleteBackup.disabled = !backupList.value;
        for (const control of form.elements) control.disabled = false;
      }
    }
  });
  restoreButton.addEventListener('click', async () => {
    const plan = restorePlan;
    const applyWasDisabled = apply.disabled;
    backup.disabled = true;
    apply.disabled = true;
    previewRestore.disabled = true;
    restoreButton.disabled = true;
    backupList.disabled = true;
    deleteBackup.disabled = true;
    backupName.disabled = true;
    close.disabled = true;
    for (const control of form.elements) control.disabled = true;
    let attempted = false;
    stopping = false;
    list.replaceChildren();
    try {
      if (!plan) throw new Error('Preview the restore first.');
      const verifyRestore = () => {
        verifyPage();
        validateLengths(plan.proposals);
        if (JSON.stringify(getStore().get(plan.key)) !== plan.record) throw new Error('The selected backup is unavailable or has changed.');
      };
      verifyRestore();
      const totalChanges = plan.proposals.filter((village) => village.name !== village.proposedName).length;
      let completed = 0;
      const result = await applyRenames({
        proposals: plan.proposals,
        confirm: (changes) => {
          const accepted = confirm(changes, { action: 'restore' });
          if (accepted) {
            verifyRestore();
            stop.disabled = false;
          }
          return accepted;
        },
        shouldStop: () => stopping,
        rename: async (village) => {
          verifyRestore();
          status.textContent = `Restoring ${village.name} [${village.id}]...`;
          await renameVillage({
            id: village.id,
            name: village.proposedName,
            token: getToken(),
            send: (...args) => { attempted = true; return send(...args); },
          });
          completed += 1;
          if (completed < totalChanges && !stopping) await wait();
        },
      });
      if (result.status === 'cancelled') status.textContent = 'Restore cancelled. No request was sent.';
      if (result.status === 'unchanged') status.textContent = 'The selected villages already have their saved names.';
      if (result.status === 'completed') {
        status.textContent = 'Restore requests confirmed. Reload and verify the villages.';
        notifyTribalWarsUI(document, 'success', status.textContent);
      }
      if (result.status === 'interrupted') status.textContent = 'Restore stopped on an unconfirmed result. Verify it before retrying; pending villages were not attempted.';
      if (result.status === 'stopped') status.textContent = 'Restore stopped. Pending villages were not attempted; reload and verify.';
      for (const village of result.results) {
        const item = document.createElement('li');
        item.textContent = `${village.name} -> ${village.proposedName} [${village.id}]: ${village.status}${village.error ? ` (${village.error})` : ''}`;
        list.append(item);
      }
    } catch (error) {
      status.textContent = error.message;
      notifyTribalWarsUI(document, 'error', error.message);
    } finally {
      stop.disabled = true;
      close.disabled = false;
      if (!attempted) {
        backup.disabled = false;
        backupName.disabled = false;
        apply.disabled = applyWasDisabled;
        previewRestore.disabled = false;
        restoreButton.disabled = false;
        backupList.disabled = !backupList.value;
        deleteBackup.disabled = !backupList.value;
        for (const control of form.elements) control.disabled = false;
      }
    }
  });
  return section;
}
