import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_CATEGORIES, NIGHT_ID, isVisible, matchAll, matchesSearch, normalizeCategory, normalizeSettings, villageKey } from '../../../src/scripts/incomings-dashboard/categories.mjs';

const at = (h, m = 0) => (h * 60 + m) * 60000;
const attack = (fields) => ({ label: 'Ram', player: { name: 'Player 1' }, target: { id: '1', label: 'Home (1|1)' }, arrivalTime: at(12), ...fields });

test('an attack is in the categories whose tags its label carries, then the night bonus', () => {
  const categories = DEFAULT_CATEGORIES.map((category) => normalizeCategory(category));
  const list = [attack({ label: '[DODGE] [snipe] Ram' }), attack({ label: 'Ram [SNIPE]' }), attack({ label: 'Noble', arrivalTime: at(3) }), attack({ label: '[RECAP] Noble', arrivalTime: at(23) + 86400000 })];
  const night = { active: true, startHour: 22, endHour: 6 };
  const matches = matchAll(categories, list, night);
  assert.deepEqual(matches.get(list[0]), ['snipe', 'dodge'], 'in category order, so Snipe gives the colour');
  assert.deepEqual(matches.get(list[1]), [], 'a tag must be at the start');
  assert.deepEqual(matches.get(list[2]), [NIGHT_ID]);
  assert.deepEqual(matches.get(list[3]), ['recap', NIGHT_ID]);
  assert.deepEqual(matchAll(categories, list).get(list[2]), [], 'night bonus unknown: none');
});

test('nothing is put in a category automatically', () => {
  assert.deepEqual(DEFAULT_CATEGORIES.map(({ id, tag }) => [id, tag]), [['snipe', 'SNIPE'], ['dodge', 'DODGE'], ['support', 'SUPPORT'], ['recap', 'RECAP']]);
  assert.deepEqual(Object.keys(normalizeCategory(DEFAULT_CATEGORIES[0])).sort(), ['color', 'id', 'name', 'tag']);
});

test('show and hide decide what is visible', () => {
  assert.equal(isVisible(['snipe'], { snipe: 'any', night: 'any' }), true);
  assert.equal(isVisible([], { snipe: 'show' }), false);
  assert.equal(isVisible(['snipe', NIGHT_ID], { snipe: 'show', night: 'hide' }), false, 'hide wins');
  assert.equal(isVisible([NIGHT_ID], { night: 'show' }), true);
  assert.equal(isVisible([], { night: 'hide' }), true);
});

test('searches labels, villages and players', () => {
  const item = attack({ origin: { label: 'Far (9|9)' } });
  assert.equal(matchesSearch(item, ''), true);
  assert.equal(matchesSearch(item, 'far'), true);
  assert.equal(matchesSearch(item, 'player 1'), true);
  assert.equal(matchesSearch(item, 'home (1'), true);
  assert.equal(matchesSearch(item, 'noble'), false);
  assert.equal(villageKey(item), '1');
  assert.equal(villageKey({ target: { label: 'X' } }), 'X');
});

test('cleans up stored and edited categories', () => {
  const category = normalizeCategory({ id: 'Bad id!', name: '  ', color: 'red', tag: '[A]<b>' });
  assert.match(category.id, /^c-/);
  assert.equal(category.name, 'Category');
  assert.equal(category.color, '#ffe14d');
  assert.equal(category.tag, 'Ab');
  assert.equal(normalizeCategory({ name: 'Watch list' }).tag, 'WATCH LIST', 'a missing tag comes from the name');
  assert.match(normalizeCategory({ id: NIGHT_ID }).id, /^c-/, 'night is reserved');
  const settings = normalizeSettings({ categories: [{ id: 'x', tag: 'X' }, { id: 'x' }], view: { x: 'show', y: 'hide', night: 'hide' }, sorted: 'yes', types: ['ram'] });
  assert.equal(settings.categories.length, 1);
  assert.deepEqual(settings.view, { x: 'show', night: 'hide' });
  assert.equal(settings.sorted, false);
  assert.deepEqual(Object.keys(settings).sort(), ['categories', 'sorted', 'view']);
  assert.equal(normalizeSettings(null).categories.length, 4);
});
