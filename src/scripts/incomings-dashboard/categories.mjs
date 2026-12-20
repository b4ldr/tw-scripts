import { hasTag } from '../../shared/label-tags.mjs';
import { inNightBonus } from '../../shared/night-bonus.mjs';

// Categories are chosen by the user: an attack is in a category when its label carries the category's tag
// ("[SNIPE] Ram …"), set with the Tag… menu and kept in the game. The one automatic category is the night
// bonus, worked out from the player's night bonus setting.
export const NIGHT_ID = 'night';
// It has no colour: attacks in it get a "night bonus" badge, so row colours only ever mean a tag you set.
export const NIGHT_CATEGORY = { id: NIGHT_ID, name: 'Night bonus', color: null, tag: '', automatic: true };

// Starting tags only: nothing is put in them until you tag an attack. Rename or delete them freely.
// List order decides the colour when an attack has several tags; new categories go at the end.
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
  return { categories: unique, sorted: raw?.sorted === true };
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
