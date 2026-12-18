(() => {
  // src/scripts/village-renamer/naming.mjs
  function proposeNames(villages, { mode, name = "", names = [], numbered = false }) {
    if (!Array.isArray(villages)) throw new Error("Villages must be a list.");
    let selectedNames;
    if (mode === "same" || mode === "numbered") {
      const trimmedName = name.trim();
      if (!trimmedName) throw new Error("Enter a village name.");
      selectedNames = villages.map(() => trimmedName);
    } else if (mode === "unique") {
      selectedNames = names.map((entry) => entry.trim()).filter(Boolean);
      if (new Set(selectedNames.map((entry) => entry.toLocaleLowerCase())).size !== selectedNames.length) {
        throw new Error("Unique names must not contain duplicates.");
      }
      if (selectedNames.length < villages.length) {
        throw new Error("Enter at least one distinct name per village.");
      }
    } else {
      throw new Error("Select a naming mode.");
    }
    return villages.map((village, index) => ({
      ...village,
      proposedName: `${mode === "numbered" || mode === "unique" && numbered ? `${String(index + 1).padStart(4, "0")} ` : ""}${selectedNames[index]}`
    }));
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

  // src/scripts/village-renamer/game-preview.mjs
  function mountGamePreview(document2) {
    if (document2.getElementById("village-renamer-preview")) {
      throw new Error("Village Renamer is already open.");
    }
    const villages = extractVillages(document2);
    const panel = document2.createElement("section");
    panel.id = "village-renamer-preview";
    panel.innerHTML = `
    <style>
      #village-renamer-preview { margin: 12px 0; padding: 14px; border: 1px solid #9d8b69; background: #f4e4bc; color: #281e14; font: 14px/1.4 sans-serif; }
      #village-renamer-preview h2 { margin: 0 0 8px; font-size: 18px; }
      #village-renamer-preview p { margin: 8px 0; }
      #village-renamer-preview label { display: block; margin: 8px 0; }
      #village-renamer-preview input[type=text], #village-renamer-preview textarea { display: block; box-sizing: border-box; max-width: 100%; width: 300px; margin-top: 4px; }
      #village-renamer-preview table { width: 100%; border-collapse: collapse; margin-top: 12px; text-align: left; }
      #village-renamer-preview th, #village-renamer-preview td { padding: 6px; border: 1px solid #c5b18a; overflow-wrap: anywhere; }
      #village-renamer-preview [hidden] { display: none; }
      #village-renamer-preview .renamer-error { color: #8d2418; font-weight: bold; }
    </style>
    <h2>Village Renamer: preview</h2>
    <p>Current page only. No villages will be renamed.</p>
    <form>
      <label>Naming mode
        <select name="mode"><option value="same">Same name</option><option value="numbered">Numbered name</option><option value="unique">Unique names</option></select>
      </label>
      <label data-single>Village name <input type="text" name="name" value="Foobar" autocomplete="off"></label>
      <div data-unique hidden>
        <label>Names, one per line <textarea name="names" rows="5"></textarea></label>
        <label><input type="checkbox" name="numbered"> Add number prefix</label>
      </div>
    </form>
    <p class="renamer-error" role="alert" hidden></p>
    <table><thead><tr><th>Current village</th><th>Proposed name</th></tr></thead><tbody></tbody></table>
    <button type="button" data-close>Close preview</button>
  `;
    const form = panel.querySelector("form");
    const rows = panel.querySelector("tbody");
    const error = panel.querySelector("[role=alert]");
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
          numbered: form.elements.numbered.checked
        });
        for (const village of proposals) {
          const row = document2.createElement("tr");
          const current = document2.createElement("td");
          const proposed = document2.createElement("td");
          current.textContent = village.coordinates ? `${village.name} (${village.coordinates})` : village.name;
          proposed.textContent = village.proposedName;
          row.append(current, proposed);
          rows.append(row);
        }
      } catch (problem) {
        error.textContent = problem.message;
        error.hidden = false;
      }
    }
    form.addEventListener("input", render);
    form.addEventListener("submit", (event) => event.preventDefault());
    panel.querySelector("[data-close]").addEventListener("click", () => panel.remove());
    document2.body.prepend(panel);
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

  // src/scripts/village-renamer/rename-canary.mjs
  async function renameCanary({ village, confirm, validate, getToken, send }) {
    if (!village || !/^\d+$/.test(String(village.id)) || typeof village.name !== "string" || typeof village.proposedName !== "string" || !village.proposedName.trim() || typeof confirm !== "function" || typeof validate !== "function" || typeof getToken !== "function" || typeof send !== "function") {
      throw new Error("A valid village, confirmation, validation, token provider, and transport are required.");
    }
    const selection = Object.freeze({
      id: String(village.id),
      name: village.name,
      proposedName: village.proposedName,
      coordinates: village.coordinates || ""
    });
    if (selection.name === selection.proposedName) return { status: "unchanged", village: selection };
    if (!await confirm(selection)) return { status: "cancelled", village: selection };
    await validate(selection);
    const token = getToken();
    await renameVillage({ id: selection.id, name: selection.proposedName, token, send });
    return { status: "renamed", village: selection };
  }

  // src/scripts/village-renamer/canary-ui.mjs
  function mountCanary(document2, panel, { getToken, send, confirm }) {
    const villages = extractVillages(document2);
    const pageUrl = document2.location.href;
    const form = panel.querySelector("form");
    const close = panel.querySelector("[data-close]");
    const section = document2.createElement("section");
    section.innerHTML = `
    <h3>Single-village test</h3>
    <label>Village to rename <select data-village><option value="">Select a village</option></select></label>
    <button type="button" data-rename>Rename selected village</button>
    <p data-result role="status" aria-live="polite"></p>
  `;
    panel.querySelector("h2").textContent = "Village Renamer: single-village test";
    panel.querySelector("h2 + p").textContent = "Current page only. One selected village can be renamed after confirmation.";
    panel.append(section);
    const select = section.querySelector("[data-village]");
    const button = section.querySelector("[data-rename]");
    const status = section.querySelector("[data-result]");
    for (const village of villages) {
      const option = document2.createElement("option");
      option.value = village.id;
      option.textContent = `${village.name}${village.coordinates ? ` (${village.coordinates})` : ""} [${village.id}]`;
      select.append(option);
    }
    button.addEventListener("click", async () => {
      button.disabled = true;
      select.disabled = true;
      close.disabled = true;
      for (const control of form.elements) control.disabled = true;
      let attempted = false;
      status.textContent = "";
      try {
        if (document2.location.href !== pageUrl) throw new Error("The page changed. Reload the page before continuing.");
        const current = extractVillages(document2);
        if (JSON.stringify(current) !== JSON.stringify(villages)) throw new Error("The village list changed. Reload the page before continuing.");
        const proposals = proposeNames(villages, {
          mode: form.elements.mode.value,
          name: form.elements.name.value,
          names: form.elements.names.value.split(/\r?\n/),
          numbered: form.elements.numbered.checked
        });
        const selected = proposals.find((village) => village.id === select.value);
        if (!selected) throw new Error("Select one village to rename.");
        const result = await renameCanary({
          village: selected,
          confirm,
          validate: (village) => {
            if (document2.location.href !== pageUrl) throw new Error("The page changed. Reload the page before continuing.");
            if (JSON.stringify(extractVillages(document2)) !== JSON.stringify(villages)) throw new Error("The village list changed. Reload the page before continuing.");
            const element = document2.querySelector(`.quickedit-vn[data-id="${village.id}"]`);
            const limit = Number(element?.getAttribute("data-length"));
            if (!Number.isSafeInteger(limit) || limit < 1) throw new Error("Village name length limit is unavailable.");
            if (village.proposedName.length > limit) throw new Error(`The proposed name exceeds the displayed limit of ${limit} characters.`);
          },
          getToken,
          send: (...args) => {
            attempted = true;
            return send(...args);
          }
        });
        if (result.status === "cancelled") status.textContent = "Cancelled. No request was sent.";
        if (result.status === "unchanged") status.textContent = "The selected village already has this name.";
        if (result.status === "renamed") status.textContent = `Confirmed: ${selected.name} -> ${selected.proposedName} [${selected.id}]. Reload to verify.`;
      } catch (error) {
        status.textContent = error.message;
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

  // src/shared/game-page.mjs
  function isGameScreen(location2, screen) {
    return location2.pathname === "/game.php" && new URLSearchParams(location2.search).get("screen") === screen;
  }

  // src/scripts/village-renamer/canary-entry.mjs
  try {
    if (!isGameScreen(location, "overview_villages")) {
      throw new Error("Open the village overview before starting the single-village test.");
    }
    mountCanary(document, mountGamePreview(document), {
      getToken: () => window.csrf_token,
      send: (...args) => window.fetch(...args),
      confirm: (village) => window.confirm(`Rename ONE village on ${location.host}?

Village: ${village.name} (${village.coordinates}) [${village.id}]
New name: ${village.proposedName}

This changes the game.`)
    });
  } catch (error) {
    alert(`Village Renamer: ${error.message}`);
  }
})();
