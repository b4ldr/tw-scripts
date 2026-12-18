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

  // src/scripts/village-renamer/game-entry.mjs
  try {
    mountGamePreview(document);
  } catch (error) {
    alert(`Village Renamer: ${error.message}`);
  }
})();
