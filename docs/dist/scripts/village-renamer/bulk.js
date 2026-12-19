// Version: 0.1.6
(() => {
  // src/scripts/village-renamer/naming.mjs
  function proposeNames(villages, { mode, name = "", names = [], numbered = false, force = false }) {
    if (!Array.isArray(villages)) throw new Error("Villages must be a list.");
    const preserved = /* @__PURE__ */ new Map();
    const usedNumbers = /* @__PURE__ */ new Set();
    let availableNames;
    if (mode === "same" || mode === "numbered") {
      const trimmedName = name.trim();
      if (!trimmedName) throw new Error("Enter a village name.");
      availableNames = villages.map(() => trimmedName);
      if (mode === "numbered" && !force) {
        villages.forEach((village, index) => {
          const match = village.name?.match(/^(\d{4,}) (.+)$/);
          if (match && match[2] === trimmedName) {
            preserved.set(index, village.name);
            usedNumbers.add(match[1].replace(/^0+/, "") || "0");
          }
        });
      }
    } else if (mode === "unique") {
      availableNames = names.map((entry) => entry.trim()).filter(Boolean);
      if (!availableNames.length) throw new Error("Enter at least one unique name.");
      const candidates = new Set(availableNames.map((entry) => entry.toLocaleLowerCase()));
      if (candidates.size !== availableNames.length) {
        throw new Error("Unique names must not contain duplicates.");
      }
      if (!force) {
        const claimed = /* @__PURE__ */ new Set();
        villages.forEach((village, index) => {
          const match = numbered ? village.name?.match(/^(\d{4,}) (.+)$/) : null;
          const currentName = numbered ? match?.[2] : village.name;
          const key = currentName?.toLocaleLowerCase();
          if (numbered && match) {
            preserved.set(index, village.name);
            claimed.add(key);
            claimed.add(village.name.toLocaleLowerCase());
            usedNumbers.add(match[1].replace(/^0+/, "") || "0");
          } else if (!numbered && key && candidates.has(key) && !claimed.has(key)) {
            preserved.set(index, village.name);
            claimed.add(key);
          }
          if (numbered && !match && village.name) claimed.add(village.name.toLocaleLowerCase());
        });
        availableNames = availableNames.filter((entry) => !claimed.has(entry.toLocaleLowerCase()));
      }
      if (force && availableNames.length < villages.length) {
        throw new Error("Force requires one distinct name per village.");
      }
      if (!numbered && !force && availableNames.length < villages.length - preserved.size) {
        throw new Error("Enable number prefixes to use fewer names than villages.");
      }
    } else {
      throw new Error("Select a naming mode.");
    }
    let nextNumber = 1;
    let nextName = 0;
    return villages.map((village, index) => {
      if (preserved.has(index)) return { ...village, proposedName: preserved.get(index) };
      if (mode === "unique" && nextName >= availableNames.length) return { ...village, proposedName: village.name, unassigned: true };
      let prefix2 = "";
      if (mode === "numbered" || mode === "unique" && numbered) {
        while (usedNumbers.has(String(nextNumber))) nextNumber += 1;
        prefix2 = `${String(nextNumber).padStart(4, "0")} `;
        nextNumber += 1;
      }
      return { ...village, proposedName: `${prefix2}${availableNames[nextName++]}` };
    });
  }

  // src/scripts/village-renamer/villages.mjs
  function extractVillages(root) {
    const elements = [...root.querySelectorAll(".quickedit-vn")];
    if (elements.length === 0) throw new Error("No villages found on this page.");
    const ids = /* @__PURE__ */ new Set();
    return elements.map((element) => {
      const id = element.getAttribute("data-id");
      const label = element.querySelector(".quickedit-label");
      const name = label?.getAttribute("data-text");
      if (!id || !/^\d+$/.test(id) || !name?.trim()) {
        throw new Error("A village is missing a valid ID or name.");
      }
      if (ids.has(id)) throw new Error(`Duplicate village ID: ${id}.`);
      ids.add(id);
      const coordinates = label.textContent.match(/\((\d+\|\d+)\)\s*K\d+\s*$/)?.[1] ?? "";
      return { id, name, coordinates };
    });
  }

  // src/scripts/village-renamer/tribal-wars-ui.mjs
  var DIALOG_ID = "village-renamer-preview";
  function mountTribalWarsDialog(document2, { title, content }) {
    const gameDialog = document2.defaultView?.Dialog;
    if (typeof gameDialog?.show === "function" && typeof gameDialog?.close === "function") {
      gameDialog.show(title, `<div id="${DIALOG_ID}" class="renamer-game-dialog" aria-labelledby="village-renamer-title">${content}</div>`);
      const element2 = document2.getElementById(DIALOG_ID);
      if (!element2) {
        gameDialog.close();
        throw new Error("The Tribal Wars dialog did not open.");
      }
      return {
        element: element2,
        gameManaged: true,
        close() {
          gameDialog.close();
          element2.remove();
        }
      };
    }
    const element = document2.createElement("dialog");
    element.id = DIALOG_ID;
    element.className = "renamer-native-dialog";
    element.setAttribute("aria-labelledby", "village-renamer-title");
    element.innerHTML = content;
    document2.body.prepend(element);
    try {
      element.showModal();
    } catch (error) {
      element.remove();
      throw error;
    }
    return {
      element,
      gameManaged: false,
      close() {
        element.close();
        element.remove();
      }
    };
  }
  function notifyTribalWarsUI(document2, type, message) {
    const method = type === "error" ? "ErrorMessage" : type === "success" ? "SuccessMessage" : null;
    const gameUI = document2.defaultView?.UI;
    if (!method || typeof gameUI?.[method] !== "function") return false;
    try {
      gameUI[method].call(gameUI, message);
      return true;
    } catch {
      return false;
    }
  }

  // src/scripts/village-renamer/game-preview.mjs
  function mountGamePreview(document2) {
    if (document2.getElementById("village-renamer-preview")) {
      throw new Error("Village Renamer is already open.");
    }
    const villages = extractVillages(document2);
    const dialog = mountTribalWarsDialog(document2, {
      title: "VillageRenamer",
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
  `
    });
    const panel = dialog.element;
    const form = panel.querySelector("form");
    const rows = panel.querySelector("tbody");
    const error = panel.querySelector("[role=alert]");
    const close = panel.querySelector("[data-close]");
    function render() {
      const mode = form.elements.mode.value;
      panel.querySelector("[data-single]").hidden = mode === "unique";
      panel.querySelector("[data-unique]").hidden = mode !== "unique";
      rows.replaceChildren();
      error.hidden = true;
      try {
        const proposals = proposeNames(villages, {
          mode,
          name: form.elements.name.value,
          names: form.elements.names.value.split(/\r?\n/),
          numbered: form.elements.numbered.checked,
          force: form.elements.force.checked
        });
        for (const village of proposals) {
          const row = document2.createElement("tr");
          const current = document2.createElement("td");
          const proposed = document2.createElement("td");
          const action = document2.createElement("td");
          current.textContent = village.coordinates ? `${village.name} (${village.coordinates})` : village.name;
          proposed.textContent = village.unassigned ? "-" : village.proposedName;
          action.textContent = village.unassigned ? "Waiting for name" : village.name === village.proposedName ? form.elements.force.checked ? "Reapply" : "Skip" : "Rename";
          row.hidden = action.textContent === "Skip" && !form.elements.showSkipped.checked;
          row.append(current, proposed, action);
          rows.append(row);
        }
      } catch (problem) {
        error.textContent = problem.message;
        error.hidden = false;
      }
    }
    form.addEventListener("input", render);
    form.addEventListener("submit", (event) => event.preventDefault());
    close.addEventListener("click", () => dialog.close());
    if (!dialog.gameManaged) {
      panel.addEventListener("cancel", (event) => {
        if (close.disabled) event.preventDefault();
      });
      panel.addEventListener("close", () => panel.remove());
    }
    render();
    return panel;
  }

  // src/shared/game-request.mjs
  function postGameAction({ send, query, form }) {
    if (typeof send !== "function") throw new Error("A request transport is required.");
    return send(`/game.php?${new URLSearchParams(query)}`, {
      method: "POST",
      headers: {
        "Accept": "application/json, text/javascript, */*; q=0.01",
        "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
        "TribalWars-Ajax": "1",
        "X-Requested-With": "XMLHttpRequest"
      },
      body: new URLSearchParams(form)
    });
  }

  // src/scripts/village-renamer/rename.mjs
  async function renameVillage({ id, name, token, send }) {
    if (!/^\d+$/.test(String(id)) || !String(id)) throw new Error("Invalid village ID.");
    if (typeof name !== "string" || !name.trim()) throw new Error("Invalid village name.");
    if (typeof token !== "string" || !token) throw new Error("Missing security token.");
    if (typeof send !== "function") throw new Error("A request transport is required.");
    let response;
    try {
      response = await postGameAction({
        send,
        query: { village: String(id), screen: "main", ajaxaction: "change_name" },
        form: { text: name, h: token }
      });
    } catch {
      throw new Error("Rename request did not complete; verify the village before retrying.");
    }
    if (!response.ok) throw new Error(`Rename request failed with HTTP ${response.status}; verify the village before retrying.`);
    let result;
    try {
      result = await response.json();
    } catch {
      throw new Error("Rename response was not valid JSON; verify the village before retrying.");
    }
    if (result?.response?.raw !== name) {
      throw new Error("Rename was not confirmed; verify the village before retrying.");
    }
    return { id: String(id), name: result.response.raw };
  }

  // src/scripts/village-renamer/rename-workflow.mjs
  async function applyRenames({ proposals, confirm, rename, shouldStop = () => false, force = false }) {
    if (!Array.isArray(proposals) || typeof confirm !== "function" || typeof rename !== "function" || typeof shouldStop !== "function") {
      throw new Error("A preview, confirmation, and rename function are required.");
    }
    const ids = /* @__PURE__ */ new Set();
    const changes = proposals.map((village) => {
      const id = String(village.id);
      if (!/^\d+$/.test(id) || ids.has(id) || typeof village.name !== "string" || typeof village.proposedName !== "string" || !village.proposedName.trim() || village.unassigned !== void 0 && typeof village.unassigned !== "boolean" || village.unassigned && village.name !== village.proposedName) {
        throw new Error("The preview contains an invalid or duplicate village.");
      }
      ids.add(id);
      return Object.freeze({ id, name: village.name, proposedName: village.proposedName, ...village.unassigned ? { unassigned: true } : {} });
    }).filter((village) => !village.unassigned && (force || village.name !== village.proposedName));
    Object.freeze(changes);
    if (changes.length === 0) return { status: "unchanged", results: [] };
    if (!await confirm(changes)) return { status: "cancelled", results: [] };
    const results = changes.map((village) => ({ ...village, status: "pending" }));
    for (const result of results) {
      if (shouldStop()) return { status: "stopped", results };
      try {
        await rename(result);
        result.status = "renamed";
      } catch (error) {
        result.status = "unconfirmed";
        result.error = error instanceof Error ? error.message : "Rename was not confirmed.";
        return { status: "interrupted", results };
      }
    }
    return { status: "completed", results };
  }

  // src/scripts/village-renamer/backup-store.mjs
  var prefix = "village-renamer:backup:v1:";
  function createBackupStore(storage, world, { createId = () => globalThis.crypto.randomUUID(), now = () => (/* @__PURE__ */ new Date()).toISOString() } = {}) {
    return {
      save(villages, name = "") {
        if (!Array.isArray(villages) || villages.length === 0) throw new Error("There are no villages to back up.");
        if (typeof name !== "string") throw new Error("Backup name must be text.");
        try {
          const key = prefix + createId();
          if (storage.getItem(key) !== null) throw new Error("Backup ID already exists.");
          const normalizedName = name.trim().slice(0, 60);
          const record = { version: 1, world, createdAt: now(), villages };
          if (normalizedName) record.name = normalizedName;
          const content = JSON.stringify(record);
          storage.setItem(key, content);
          if (storage.getItem(key) !== content) throw new Error("Backup verification failed.");
          return key;
        } catch {
          throw new Error("Could not save and verify the backup in local storage. No villages were renamed.");
        }
      },
      get(key) {
        if (typeof key !== "string" || !key.startsWith(prefix)) return null;
        const content = storage.getItem(key);
        if (content === null) return null;
        const record = JSON.parse(content);
        if (record?.version !== 1 || record.world !== world || !Array.isArray(record.villages) || record.name !== void 0 && typeof record.name !== "string") return null;
        return { key, ...record };
      },
      list() {
        const backups = [];
        for (let index = 0; index < storage.length; index += 1) {
          const key = storage.key(index);
          if (!key?.startsWith(prefix)) continue;
          try {
            const record = JSON.parse(storage.getItem(key));
            if (record?.version === 1 && record.world === world && typeof record.createdAt === "string" && Array.isArray(record.villages) && (record.name === void 0 || typeof record.name === "string")) {
              backups.push({ key, ...record });
            }
          } catch {
            continue;
          }
        }
        return backups.sort((first, second) => second.createdAt.localeCompare(first.createdAt));
      },
      delete(key) {
        try {
          if (!this.get(key)) return false;
        } catch {
          return false;
        }
        try {
          storage.removeItem(key);
          if (storage.getItem(key) !== null) throw new Error("Backup deletion could not be verified.");
          return true;
        } catch {
          throw new Error("Could not delete the backup from local storage.");
        }
      }
    };
  }

  // src/scripts/village-renamer/restore-preview.mjs
  function prepareRestore(current, saved) {
    if (!Array.isArray(current) || !Array.isArray(saved) || saved.length === 0) {
      throw new Error("The saved backup does not contain villages.");
    }
    const savedNames = /* @__PURE__ */ new Map();
    for (const village of saved) {
      if (!village || !/^\d+$/.test(String(village.id)) || typeof village.name !== "string" || !village.name.trim() || savedNames.has(String(village.id))) {
        throw new Error("The saved backup contains an invalid or duplicate village.");
      }
      savedNames.set(String(village.id), village.name);
    }
    const currentIds = new Set(current.map((village) => String(village.id)));
    const missing = [...savedNames.keys()].filter((id) => !currentIds.has(id));
    if (missing.length) throw new Error(`The current page is missing ${missing.length} villages from this backup. No changes were made.`);
    return current.filter((village) => savedNames.has(String(village.id))).map((village) => ({
      ...village,
      proposedName: savedNames.get(String(village.id))
    }));
  }

  // src/scripts/village-renamer/request-throttle.mjs
  function createRequestThrottle({ intervalMs = 200, wait, now = () => performance.now() }) {
    if (!Number.isFinite(intervalMs) || intervalMs < 0) throw new Error("Request interval must be a non-negative number.");
    if (typeof wait !== "function" || typeof now !== "function") throw new Error("Request throttle requires wait and clock functions.");
    let lastStartedAt = null;
    return async function waitForRequestSlot() {
      if (lastStartedAt !== null) {
        const remaining = intervalMs - (now() - lastStartedAt);
        if (remaining > 0) await wait(remaining);
      }
      lastStartedAt = now();
    };
  }

  // src/scripts/village-renamer/bulk-ui.mjs
  function mountBulk(document2, panel, { confirm, confirmDelete = (record) => document2.defaultView.confirm(`Delete backup \u201C${record.name || record.createdAt}\u201D?`), getToken, send, getStorage = () => document2.defaultView.localStorage, wait = (delay) => new Promise((resolve) => setTimeout(resolve, delay)), now = () => document2.defaultView.performance.now() }) {
    const villages = extractVillages(document2);
    const pageUrl = document2.location.href;
    const form = panel.querySelector("form");
    const close = panel.querySelector("[data-close]");
    const section = document2.createElement("section");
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
    panel.querySelector("h2").textContent = "Village Renamer: bulk rename";
    panel.querySelector("h2 + p").textContent = "Current page only. Names change after confirmation.";
    panel.append(section);
    const backup = section.querySelector("[data-backup]");
    const backupName = section.querySelector("[data-backup-name]");
    const apply = section.querySelector("[data-apply]");
    const stop = section.querySelector("[data-stop]");
    const status = section.querySelector("[data-result]");
    const list = section.querySelector("[data-results]");
    const backupList = section.querySelector("[data-backup-list]");
    const deleteBackup = section.querySelector("[data-delete-backup]");
    const previewRestore = section.querySelector("[data-preview-restore]");
    const restorePreview = section.querySelector("[data-restore-preview]");
    const restoreButton = section.querySelector("[data-restore]");
    const restoreRows = restorePreview.querySelector("tbody");
    let restorePlan = null;
    let stopping = false;
    const getStore = () => createBackupStore(getStorage(), document2.location.origin);
    const waitForRequestSlot = createRequestThrottle({ intervalMs: 200, wait, now });
    function refreshBackups(selectedKey = backupList.value) {
      const backups = getStore().list();
      backupList.replaceChildren();
      if (backups.length === 0) {
        const option = document2.createElement("option");
        option.value = "";
        option.textContent = "No saved backups";
        backupList.append(option);
      }
      backupList.disabled = backups.length === 0;
      deleteBackup.disabled = backups.length === 0;
      for (const record of backups) {
        const option = document2.createElement("option");
        option.value = record.key;
        option.textContent = record.name ? `${record.name} \u2014 ${record.createdAt}` : record.createdAt;
        backupList.append(option);
      }
      if (backups.length) backupList.value = backups.some((record) => record.key === selectedKey) ? selectedKey : backups[0].key;
    }
    try {
      refreshBackups();
    } catch {
      backupList.disabled = true;
      deleteBackup.disabled = true;
      status.textContent = "Local storage is unavailable.";
    }
    function verifyPage() {
      if (document2.location.href !== pageUrl) throw new Error("The page changed. Reload before continuing.");
      if (JSON.stringify(extractVillages(document2)) !== JSON.stringify(villages)) throw new Error("The village list changed. Reload before continuing.");
    }
    function validateLengths(proposals, force = false) {
      for (const village of proposals.filter((entry) => !entry.unassigned && (force || entry.name !== entry.proposedName))) {
        const element = document2.querySelector(`.quickedit-vn[data-id="${village.id}"]`);
        const limit = Number(element?.getAttribute("data-length"));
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
        force: form.elements.force.checked
      });
      validateLengths(proposals, form.elements.force.checked);
      return proposals;
    }
    function verify(expected, force) {
      if (form.elements.force.checked !== force || JSON.stringify(snapshot()) !== JSON.stringify(expected)) throw new Error("The preview changed. Review it before continuing.");
    }
    form.addEventListener("input", () => {
      status.textContent = "";
    });
    backupList.addEventListener("change", () => {
      restorePlan = null;
      restorePreview.hidden = true;
    });
    deleteBackup.addEventListener("click", () => {
      try {
        const store = getStore();
        const record = store.get(backupList.value);
        if (!record) throw new Error("Select an available backup to delete.");
        if (!confirmDelete(record)) return;
        if (!store.delete(record.key)) throw new Error("The selected backup is no longer available.");
        refreshBackups();
        restorePlan = null;
        restorePreview.hidden = true;
        status.textContent = `Backup \u201C${record.name || record.createdAt}\u201D deleted.`;
        notifyTribalWarsUI(document2, "success", status.textContent);
      } catch (error) {
        status.textContent = error.message;
        notifyTribalWarsUI(document2, "error", error.message);
      }
    });
    backup.addEventListener("click", () => {
      try {
        verifyPage();
        const name = backupName.value.trim();
        const key = getStore().save(villages, name);
        refreshBackups(key);
        backupName.value = "";
        restorePlan = null;
        restorePreview.hidden = true;
        status.textContent = name ? `Backup \u201C${name}\u201D saved locally.` : "Names saved locally.";
        notifyTribalWarsUI(document2, "success", status.textContent);
      } catch (error) {
        status.textContent = error.message;
        notifyTribalWarsUI(document2, "error", error.message);
      }
    });
    stop.addEventListener("click", () => {
      stopping = true;
      stop.disabled = true;
      status.textContent = "Stopping after the current request.";
    });
    previewRestore.addEventListener("click", () => {
      restorePlan = null;
      restorePreview.hidden = true;
      restoreRows.replaceChildren();
      try {
        verifyPage();
        const record = getStore().get(backupList.value);
        if (!record) throw new Error("Select an available backup.");
        const proposals = prepareRestore(villages, record.villages);
        validateLengths(proposals);
        restorePlan = { key: record.key, record: JSON.stringify(record), proposals };
        for (const village of proposals) {
          const row = document2.createElement("tr");
          const current = document2.createElement("td");
          const restored = document2.createElement("td");
          current.textContent = `${village.name} [${village.id}]`;
          restored.textContent = village.proposedName;
          row.append(current, restored);
          restoreRows.append(row);
        }
        restorePreview.hidden = false;
        status.textContent = "Review the restore preview before confirming.";
      } catch (error) {
        status.textContent = error.message;
        notifyTribalWarsUI(document2, "error", error.message);
      }
    });
    apply.addEventListener("click", async () => {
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
        const waiting = expected.filter((village) => village.unassigned).length;
        const waitingMessage = `${waiting} ${waiting === 1 ? "village is" : "villages are"} waiting for a name.`;
        const result = await applyRenames({
          proposals: expected,
          force,
          confirm: (changes) => {
            const accepted = confirm(changes, { action: "rename", force });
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
            await waitForRequestSlot();
            await renameVillage({
              id: village.id,
              name: village.proposedName,
              token: getToken(),
              send: (...args) => {
                attempted = true;
                return send(...args);
              }
            });
          }
        });
        if (result.status === "cancelled") status.textContent = "Cancelled. No request was sent.";
        if (result.status === "unchanged") status.textContent = waiting ? `No available names. ${waitingMessage}` : "No names need changing.";
        if (result.status === "completed") {
          status.textContent = `All requests confirmed. Reload and verify the villages.${waiting ? ` ${waitingMessage}` : ""}`;
          notifyTribalWarsUI(document2, "success", status.textContent);
        }
        if (result.status === "interrupted") status.textContent = "Stopped on an unconfirmed result. Verify it before retrying; pending villages were not attempted.";
        if (result.status === "stopped") status.textContent = "Stopped. Pending villages were not attempted; reload and verify.";
        for (const village of result.results) {
          const item = document2.createElement("li");
          item.textContent = `${village.name} -> ${village.proposedName} [${village.id}]: ${village.status}${village.error ? ` (${village.error})` : ""}`;
          list.append(item);
        }
      } catch (error) {
        status.textContent = error.message;
        notifyTribalWarsUI(document2, "error", error.message);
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
    restoreButton.addEventListener("click", async () => {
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
        if (!plan) throw new Error("Preview the restore first.");
        const verifyRestore = () => {
          verifyPage();
          validateLengths(plan.proposals);
          if (JSON.stringify(getStore().get(plan.key)) !== plan.record) throw new Error("The selected backup is unavailable or has changed.");
        };
        verifyRestore();
        const result = await applyRenames({
          proposals: plan.proposals,
          confirm: (changes) => {
            const accepted = confirm(changes, { action: "restore" });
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
            await waitForRequestSlot();
            await renameVillage({
              id: village.id,
              name: village.proposedName,
              token: getToken(),
              send: (...args) => {
                attempted = true;
                return send(...args);
              }
            });
          }
        });
        if (result.status === "cancelled") status.textContent = "Restore cancelled. No request was sent.";
        if (result.status === "unchanged") status.textContent = "The selected villages already have their saved names.";
        if (result.status === "completed") {
          status.textContent = "Restore requests confirmed. Reload and verify the villages.";
          notifyTribalWarsUI(document2, "success", status.textContent);
        }
        if (result.status === "interrupted") status.textContent = "Restore stopped on an unconfirmed result. Verify it before retrying; pending villages were not attempted.";
        if (result.status === "stopped") status.textContent = "Restore stopped. Pending villages were not attempted; reload and verify.";
        for (const village of result.results) {
          const item = document2.createElement("li");
          item.textContent = `${village.name} -> ${village.proposedName} [${village.id}]: ${village.status}${village.error ? ` (${village.error})` : ""}`;
          list.append(item);
        }
      } catch (error) {
        status.textContent = error.message;
        notifyTribalWarsUI(document2, "error", error.message);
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

  // src/shared/game-page.mjs
  function isGameScreen(location2, screen) {
    return location2.pathname === "/game.php" && new URLSearchParams(location2.search).get("screen") === screen;
  }
  function getGameScreenUrl(location2, screen, parameters = {}) {
    if (typeof screen !== "string" || !/^[a-z0-9_]+$/i.test(screen)) throw new Error("A valid game screen is required.");
    const current = new URL(location2.href);
    const target = new URL("/game.php", current.origin);
    for (const key of ["village", "t"]) {
      const value = current.searchParams.get(key);
      if (value !== null) target.searchParams.set(key, value);
    }
    for (const [key, value] of Object.entries(parameters)) {
      if (value === void 0 || value === null || value === "") target.searchParams.delete(key);
      else target.searchParams.set(key, String(value));
    }
    target.searchParams.set("screen", screen);
    return target.href;
  }
  function ensureGameScreen(window2, screen, parameters = {}) {
    if (isGameScreen(window2.location, screen)) return true;
    window2.location.assign(getGameScreenUrl(window2.location, screen, parameters));
    return false;
  }

  // src/scripts/village-renamer/bulk-entry.mjs
  try {
    if (ensureGameScreen(window, "overview_villages")) {
      mountBulk(document, mountGamePreview(document), {
        confirm: (changes, { action = "rename", force = false } = {}) => window.confirm(`${action === "restore" ? "Restore" : "Rename"} ${changes.length} villages on ${location.host}?

Only villages on this page are included. Check the preview before confirming.${force ? " Matching names will also be reapplied." : ""} Names are not backed up automatically.

This changes the game.`),
        getToken: () => window.csrf_token,
        send: (...args) => window.fetch(...args)
      });
    }
  } catch (error) {
    alert(`Village Renamer: ${error.message}`);
  }
})();
