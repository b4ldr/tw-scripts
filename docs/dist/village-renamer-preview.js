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
      let prefix = "";
      if (mode === "numbered" || mode === "unique" && numbered) {
        while (usedNumbers.has(String(nextNumber))) nextNumber += 1;
        prefix = `${String(nextNumber).padStart(4, "0")} `;
        nextNumber += 1;
      }
      return { ...village, proposedName: `${prefix}${availableNames[nextName++]}` };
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

  // src/shared/game-page.mjs
  function isGameScreen(location, screen) {
    return location.pathname === "/game.php" && new URLSearchParams(location.search).get("screen") === screen;
  }
  function getGameScreenUrl(location, screen, parameters = {}) {
    if (typeof screen !== "string" || !/^[a-z0-9_]+$/i.test(screen)) throw new Error("A valid game screen is required.");
    const current = new URL(location.href);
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

  // src/scripts/village-renamer/game-entry.mjs
  try {
    if (ensureGameScreen(window, "overview_villages")) mountGamePreview(document);
  } catch (error) {
    alert(`Village Renamer: ${error.message}`);
  }
})();
