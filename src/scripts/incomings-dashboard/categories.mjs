import { hasTag } from '../../shared/label-tags.mjs';
import { inNightBonus } from '../../shared/night-bonus.mjs';

// Categories are chosen by the user: an attack is in a category when its label carries the category's tag
// ("[SNIPE] Ram …"), set with the Tag… menu and kept in the game. The one automatic category is the night
// bonus, worked out from the player's night bonus setting.
export const VIEW_MODES = ['any', 'show', 'hide'];
export const NIGHT_ID = 'night';
// It has no colour: attacks in it get a "night bonus" badge, so row colours only ever mean a tag you set.
export const NIGHT_CATEGORY = { id: NIGHT_ID, name: 'Night bonus', color: null, tag: '', automatic: true };

// Starting tags only: nothing is put in them until you tag an attack. Rename or delete them freely.
export const DEFAULT_CATEGORIES = [
  { id: 'snipe', name: 'Snipe', color: '#e04fb0', tag: 'SNIPE' },
  { id: 'dodge', name: 'Dodge', color: '#ffe14d', tag: 'DODGE' },
  { id: 'support', name: 'Needs support', color: '#2ec4b6', tag: 'SUPPORT' },
  { id: 'recap', name: 'Recap', color: '#4f9ff0', tag: 'RECAP' },
];

const cleanTag = (value) => String(value ?? '').replace(/[^\p{L}\p{N} _-]/gu, '').trim().slice(0, 20);

// Fills in defaults and drops anything invalid. A category without a tag gets one from its name.
export function normalizeCategory(raw = {}) {
  const valid = /^[a-z0-9-]{1,40}$/.test(String(raw.id ?? '')) && raw.id !== NIGHT_ID;
  const name = String(raw.name ?? '').trim().slice(0, 40) || 'Category';
  return {
    id: valid ? String(raw.id) : `c-${Math.random().toString(36).slice(2, 10)}`,
    name,
    color: /^#[0-9a-f]{6}$/i.test(String(raw.color ?? '')) ? String(raw.color).toLowerCase() : '#ffe14d',
    tag: cleanTag(raw.tag) || cleanTag(name).toUpperCase() || 'TAG',
  };
}

export function normalizeSettings(raw) {
  const categories = (Array.isArray(raw?.categories) ? raw.categories : DEFAULT_CATEGORIES).map((category) => normalizeCategory(category));
  const unique = categories.filter((category, index) => categories.findIndex((other) => other.id === category.id) === index);
  const ids = [...unique.map(({ id }) => id), NIGHT_ID];
  const view = Object.fromEntries(ids.map((id) => [id, VIEW_MODES.includes(raw?.view?.[id]) ? raw.view[id] : 'any']));
  return { categories: unique, view, sorted: raw?.sorted === true };
}

export const villageKey = (command) => command.target?.id || command.target?.label || '';

// Map of attack → ids of its categories: the tagged ones in list order, then 'night' if it lands in the night
// bonus. The first tagged one gives the row colour. `night` comes from night-bonus.mjs (null while unknown).
export function matchAll(categories, attacks, night = null) {
  return new Map(attacks.map((attack) => {
    const ids = categories.filter((category) => hasTag(attack.label, category.tag)).map(({ id }) => id);
    if (inNightBonus(attack.arrivalTime, night)) ids.push(NIGHT_ID);
    return [attack, ids];
  }));
}

// Shown unless it is in a category set to "hide", or some category is set to "show" and it is in none of them.
export function isVisible(categoryIds, view) {
  if (categoryIds.some((id) => view[id] === 'hide')) return false;
  const shown = Object.keys(view).filter((id) => view[id] === 'show');
  return shown.length === 0 || categoryIds.some((id) => shown.includes(id));
}

// Free-text search over the label, both villages and the attacker's name.
export function matchesSearch(attack, text) {
  const needle = String(text ?? '').trim().toLowerCase();
  if (!needle) return true;
  return [attack.label, attack.target?.label, attack.origin?.label, attack.player?.name].some((value) => String(value ?? '').toLowerCase().includes(needle));
}
