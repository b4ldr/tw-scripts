import { renameCommand } from '../../shared/command-rename.mjs';
import { INCOMINGS_TABLE_ID, incomingColumns, readIncomingCommands } from '../../shared/incomings.mjs';
import { createJsonStore } from '../../shared/json-store.mjs';
import { escapeHtml, notifyTribalWarsUI } from '../../shared/tribal-wars-ui.mjs';
import { addTag, hasTag, removeTag } from '../../shared/label-tags.mjs';
import { formatNightBonus } from '../../shared/night-bonus.mjs';
import { DEFAULT_CATEGORIES, NIGHT_CATEGORY, NIGHT_ID, isVisible, matchAll, matchesSearch, normalizeCategory, normalizeSettings } from './categories.mjs';
import { NIGHT_CLASS, TAG_MENU_CLASS, addNightMarks, addTagMenus, clearTableView, renderTable, writeCategoryStyles } from './table-view.mjs';

export const PANEL_ID = 'incomings-dashboard';
const STYLE_ID = 'incomings-dashboard-style';
export const STORE_NAMESPACE = 'incomings-dashboard';
const tableListeners = new WeakMap();

const STYLES = `
  #${PANEL_ID} { margin: 8px 0; padding: 6px 10px; border: 1px solid #9d8b69; background: #f4e4bc; color: #281e14; }
  #${PANEL_ID} p { margin: 4px 0; }
  #${PANEL_ID} table { border-collapse: collapse; margin: 4px 0; }
  #${PANEL_ID} td, #${PANEL_ID} th { padding: 2px 6px; text-align: left; }
  #${PANEL_ID} .swatch { display: inline-block; width: 14px; height: 14px; border: 1px solid #7d6b49; vertical-align: middle; }
  #${PANEL_ID} fieldset { margin: 6px 0; border: 1px solid #9d8b69; }
  #${PANEL_ID} fieldset label { margin-right: 10px; white-space: nowrap; }
  #${PANEL_ID} [data-status].error { color: #8d2418; font-weight: bold; }
`;

function writeStyles(document) {
  if (document.getElementById(STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = STYLES;
  (document.head ?? document.body).append(style);
}

const plural = (count, one, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;

function editorHtml(category, isNew) {
  const value = (field) => escapeHtml(category[field] ?? '');
  return `
    <form data-editor data-id="${escapeHtml(category.id)}">
      <fieldset>
        <legend>${isNew ? 'New category' : `Edit ${escapeHtml(category.name)}`}</legend>
        <p><label>Name <input name="name" maxlength="40" value="${value('name')}" required></label>
          <label>Colour <input type="color" name="color" value="${value('color')}"></label>
          <label>Tag <input name="tag" maxlength="20" value="${value('tag')}"></label></p>
        <p>Tag attacks with the <strong>Tag…</strong> menu on their row: the label becomes <code>[${value('tag') || 'TAG'}] old label</code>. Changing the tag here leaves attacks with the old tag out.</p>
        <p><button type="submit" class="btn">Save category</button>
          ${isNew ? '' : '<button type="button" class="btn" data-action="delete">Delete</button>'}
          <button type="button" class="btn" data-action="cancel">Cancel</button></p>
      </fieldset>
    </form>`;
}

function readEditor(form) {
  const field = (name) => form.querySelector(`[name="${name}"]`)?.value ?? '';
  return normalizeCategory({ id: form.getAttribute('data-id'), name: field('name'), color: field('color'), tag: field('tag') });
}

// Mounts the dashboard above the incoming form (outside it, so nothing here submits the game's form).
// Reads only the table on this page. Tagging sends one rename per choice. loadNightBonus (optional) returns
// the night bonus that applies to you (night-bonus.mjs); until it answers, no attack counts as night bonus.
export function mountDashboard({ window, document = window.document, storage, send, getToken, villageId, world, loadNightBonus = null }) {
  const table = document.getElementById(INCOMINGS_TABLE_ID);
  if (!table) throw new Error('The incoming commands table was not found. Open Overviews, Incoming.');
  const store = createJsonStore(storage, STORE_NAMESPACE);
  let settings = normalizeSettings(store.get(world));
  let search = '';
  let editing = null;
  let busy = false;
  let status = { text: '', error: false };
  let last = null;
  let night = null;
  let nightNote = loadNightBonus ? 'Night bonus: loading your settings…' : '';
  const arrivalColumn = incomingColumns(table).arrival;

  writeStyles(document);
  document.getElementById(PANEL_ID)?.remove();
  const panel = document.createElement('div');
  panel.id = PANEL_ID;
  panel.innerHTML = `
    <p><strong>Incomings dashboard</strong>: <span data-summary></span></p>
    <p><button type="button" class="btn" data-action="sort"></button>
      <label>Search <input type="search" data-search placeholder="label, village or player"></label></p>
    <div data-categories></div>
    <p data-night></p>
    <p data-status role="status" aria-live="polite"></p>
    <div data-editor-slot></div>`;
  (table.closest('form') ?? table).before(panel);
  const part = (name) => panel.querySelector(`[data-${name}]`);

  const save = () => store.set(world, settings);
  const setStatus = (text, error = false) => {
    status = { text, error };
    part('status').textContent = text;
    part('status').classList.toggle('error', error);
  };

  const showMenu = (category) => {
    const options = [['any', 'Any'], ['show', 'Show only'], ['hide', 'Hide']].map(([mode, label]) => `<option value="${mode}"${settings.view[category.id] === mode ? ' selected' : ''}>${label}</option>`).join('');
    return `<select data-view="${escapeHtml(category.id)}" aria-label="${escapeHtml(category.name)}: show">${options}</select>`;
  };

  function renderCategories() {
    const rows = settings.categories.map((category, index) => `<tr data-category="${escapeHtml(category.id)}">
        <td><span class="swatch" style="background:${category.color}"></span></td>
        <td>${escapeHtml(category.name)}</td>
        <td>[${escapeHtml(category.tag)}]</td>
        <td><strong>${last.counts[category.id]}</strong></td>
        <td>${showMenu(category)}</td>
        <td><button type="button" class="btn" data-action="edit" data-id="${escapeHtml(category.id)}">Edit</button>
          ${index > 0 ? `<button type="button" class="btn" data-action="up" data-id="${escapeHtml(category.id)}" title="Move up: higher categories give the row colour">Up</button>` : ''}</td>
      </tr>`);
    rows.push(`<tr data-category="${NIGHT_ID}">
        <td><span class="${NIGHT_CLASS}" style="margin:0">night</span></td>
        <td>${escapeHtml(NIGHT_CATEGORY.name)}</td>
        <td>automatic</td>
        <td><strong>${last.counts[NIGHT_ID]}</strong></td>
        <td>${showMenu(NIGHT_CATEGORY)}</td>
        <td></td>
      </tr>`);
    part('categories').innerHTML = `
      <table><tr><th></th><th>Category</th><th>Tag</th><th>Attacks</th><th>Show</th><th></th></tr>${rows.join('')}</table>
      <p><button type="button" class="btn" data-action="add">Add category</button> <button type="button" class="btn" data-action="defaults">Default categories</button></p>`;
  }

  function refresh() {
    // Our gaps and badges sit in the arrival cells; remove them first so the times are read from the game's text.
    clearTableView(table);
    const commands = readIncomingCommands(document);
    const attacks = commands.filter((command) => command.kind === 'attack');
    const categories = [...settings.categories, NIGHT_CATEGORY];
    writeCategoryStyles(document, categories);
    const matches = matchAll(settings.categories, attacks, night);
    const visible = new Map(attacks.map((attack) => [attack, isVisible(matches.get(attack), settings.view) && matchesSearch(attack, search)]));
    renderTable(document, table, { commands, attacks, categories, matches, visible, sorted: settings.sorted, arrivalColumn });
    if (night?.active) addNightMarks(document, attacks, night, arrivalColumn);
    addTagMenus(document, attacks, settings.categories, { disabled: busy });
    const counts = Object.fromEntries(categories.map(({ id }) => [id, attacks.filter((attack) => matches.get(attack).includes(id)).length]));
    const shown = attacks.filter((attack) => visible.get(attack)).length;
    const villages = new Set(attacks.map((attack) => attack.target?.id || attack.target?.label)).size;
    last = { commands, attacks, matches, visible, counts, shown };

    part('summary').textContent = attacks.length ? `${plural(attacks.length, 'attack')} on ${plural(villages, 'village')} on this page, ${shown} shown.` : 'No incoming attacks on this page.';
    panel.querySelector('[data-action="sort"]').textContent = settings.sorted ? 'Game order' : 'Sort by village, then arrival';
    part('night').textContent = night?.active ? `${night.source === 'player' ? 'Your night bonus' : 'Night bonus'}: ${formatNightBonus(night)} server time, from ${night.source === 'player' ? 'your settings' : 'the world settings'}.` : nightNote;
    renderCategories();
    return last;
  }

  function openEditor(category, isNew) {
    editing = { id: category.id, isNew };
    part('editor-slot').innerHTML = editorHtml(category, isNew);
    part('editor-slot').querySelector('[name="name"]').focus?.();
  }

  function closeEditor() {
    editing = null;
    part('editor-slot').innerHTML = '';
  }

  // Sends one rename and updates the label on the page. Returns true when the game took it.
  async function relabel(attack, text) {
    if (busy) return false;
    busy = true;
    for (const element of table.querySelectorAll(`.${TAG_MENU_CLASS}`)) element.disabled = true;
    setStatus(`Renaming "${attack.label}"…`);
    try {
      await renameCommand({ id: attack.id, village: villageId, text, token: getToken(), send });
      const label = attack.row.querySelector('.quickedit-label');
      if (label) label.textContent = text;
      return true;
    } catch (error) {
      setStatus(`${error.message}`, true);
      notifyTribalWarsUI(document, 'error', error.message);
      return false;
    } finally {
      busy = false;
      refresh();
    }
  }

  // From a row's Tag… menu: "add:<category id>" or "remove:<category id>".
  async function tagFromMenu(commandId, choice) {
    const [action, id] = String(choice).split(':');
    const category = settings.categories.find((other) => other.id === id);
    const attack = last?.attacks.find((other) => other.id === commandId);
    if (!category?.tag || !attack || !['add', 'remove'].includes(action)) return;
    const text = action === 'add' ? addTag(attack.label, category.tag) : removeTag(attack.label, category.tag);
    if (!text) {
      setStatus('The label would be empty, so the tag was kept.', true);
      refresh();
      return;
    }
    if (await relabel(attack, text)) setStatus(`Renamed to "${text}".`);
  }

  const actions = {
    sort: () => { settings.sorted = !settings.sorted; save(); refresh(); },
    add: () => openEditor(normalizeCategory({ name: 'New category' }), true),
    edit: (id) => openEditor(settings.categories.find((category) => category.id === id), false),
    cancel: () => closeEditor(),
    delete: () => {
      if (!window.confirm?.('Delete this category?')) return;
      settings.categories = settings.categories.filter((category) => category.id !== editing.id);
      delete settings.view[editing.id];
      closeEditor(); save(); refresh();
    },
    up: (id) => {
      const index = settings.categories.findIndex((category) => category.id === id);
      if (index > 0) [settings.categories[index - 1], settings.categories[index]] = [settings.categories[index], settings.categories[index - 1]];
      save(); refresh();
    },
    defaults: () => {
      if (!window.confirm?.('Replace your categories with the default ones?')) return;
      settings = normalizeSettings({ ...settings, categories: DEFAULT_CATEGORIES, view: { [NIGHT_ID]: settings.view[NIGHT_ID] } });
      closeEditor(); save(); refresh();
    },
  };

  panel.addEventListener('click', (event) => {
    const button = event.target.closest?.('[data-action]');
    if (!button || !panel.contains(button)) return;
    event.preventDefault();
    actions[button.getAttribute('data-action')]?.(button.getAttribute('data-id'));
  });
  panel.addEventListener('change', (event) => {
    const id = event.target.getAttribute?.('data-view');
    if (!id) return;
    settings.view[id] = event.target.value;
    save(); refresh();
  });
  // The menus live in the game's table, so the listener goes there; a second run replaces the first one's.
  const onTagMenu = (event) => {
    if (!event.target.classList?.contains(TAG_MENU_CLASS)) return;
    tagFromMenu(event.target.getAttribute('data-command'), event.target.value);
  };
  table.removeEventListener('change', tableListeners.get(table));
  tableListeners.set(table, onTagMenu);
  table.addEventListener('change', onTagMenu);
  panel.addEventListener('input', (event) => {
    if (!event.target.hasAttribute?.('data-search')) return;
    search = event.target.value;
    refresh();
  });
  panel.addEventListener('submit', (event) => {
    event.preventDefault();
    const category = readEditor(event.target);
    const index = settings.categories.findIndex((other) => other.id === category.id);
    if (index === -1) {
      settings.categories.push(category);
      settings.view[category.id] = 'any';
    } else settings.categories[index] = category;
    closeEditor(); save(); refresh();
    setStatus(`Saved ${category.name}.`);
  });

  refresh();
  const ready = loadNightBonus
    ? Promise.resolve().then(loadNightBonus).then((result) => {
      night = result?.active ? result : null;
      nightNote = night ? '' : 'Night bonus: none on this world.';
    }).catch((error) => {
      nightNote = `Night bonus: your settings could not be loaded (${error.message}).`;
    }).then(() => { refresh(); })
    : Promise.resolve();
  return {
    panel,
    ready,
    refresh,
    tag: (commandId, choice) => tagFromMenu(commandId, choice),
    get state() { return { settings, last, status, editing, busy, night }; },
  };
}
