import test from 'node:test';
import assert from 'node:assert/strict';
import { Window } from 'happy-dom';
import { parseWorldXml } from '../../src/shared/world-config.mjs';
import { readFile } from 'node:fs/promises';
import { createNightBonusLoader, formatNightBonus, inNightBonus, parseNightBonusSettings, readNightBonus } from '../../src/shared/night-bonus.mjs';

const settingsHtml = await readFile(new URL('../fixtures/incomings-dashboard/settings-night-bonus.html', import.meta.url), 'utf8');
const { DOMParser } = new Window();
const html = (body) => new DOMParser().parseFromString(`<html><body>${body}</body></html>`, 'text/html');

const at = (h, m = 0) => (h * 60 + m) * 60000;

test('reads the night bonus from get_config', () => {
  const config = parseWorldXml('<config><speed>1</speed><night><active>1</active><start_hour>0</start_hour><end_hour>8</end_hour><def_factor>2</def_factor></night></config>', new Window().DOMParser);
  assert.deepEqual(readNightBonus(config), { active: true, startHour: 0, endHour: 8, defenceFactor: 2 });
  assert.deepEqual(readNightBonus({ night: { active: 0, start_hour: 0, end_hour: 8 } }), { active: false });
  assert.deepEqual(readNightBonus({ night: { active: 1, start_hour: 8, end_hour: 8 } }), { active: false }, 'an empty window');
  assert.deepEqual(readNightBonus({ night: { active: 1, start_hour: 'x', end_hour: 8 } }), { active: false });
  assert.deepEqual(readNightBonus({}), { active: false });
  assert.deepEqual(readNightBonus(null), { active: false });
  assert.equal(readNightBonus({ night: { active: 1, start_hour: 23, end_hour: 7 } }).defenceFactor, null);
});

test('tells whether a clock time is in the night bonus, also across midnight and on later days', () => {
  const night = { active: true, startHour: 0, endHour: 8 };
  assert.equal(inNightBonus(at(0), night), true);
  assert.equal(inNightBonus(at(7, 59), night), true);
  assert.equal(inNightBonus(at(8), night), false);
  assert.equal(inNightBonus(at(3) + 2 * 86400000, night), true);
  const late = { active: true, startHour: 22, endHour: 8 };
  assert.equal(inNightBonus(at(23), late), true);
  assert.equal(inNightBonus(at(5), late), true);
  assert.equal(inNightBonus(at(12), late), false);
  assert.equal(inNightBonus(at(0), { active: true, startHour: 20, endHour: 24 }), false, '24 is midnight');
  assert.equal(inNightBonus(at(21), { active: true, startHour: 20, endHour: 24 }), true);
  assert.equal(inNightBonus(at(1), { active: false }), false);
  assert.equal(inNightBonus(null, night), false);
  assert.equal(inNightBonus(at(1), null), false);
});

test('formats the hours', () => {
  assert.equal(formatNightBonus({ active: true, startHour: 0, endHour: 8 }), '00:00–08:00');
  assert.equal(formatNightBonus({ active: true, startHour: 22, endHour: 24 }), '22:00–00:00');
  assert.equal(formatNightBonus({ active: false }), 'none');
});

test('reads your own night bonus from the settings page', () => {
  assert.deepEqual(parseNightBonusSettings(html(settingsHtml)), { active: true, startHour: 2, endHour: 10, source: 'player' });
  const late = settingsHtml.replace('value="2" selected', 'value="2"').replace('value="23" >', 'value="23" selected>').replace('02:00-10:00', '23:00-07:00');
  assert.deepEqual(parseNightBonusSettings(html(late)), { active: true, startHour: 23, endHour: 7, source: 'player' });
  const noFrame = settingsHtml.replace('(Time Frame: 02:00-10:00)', '');
  assert.equal(parseNightBonusSettings(html(noFrame)).endHour, 10, 'falls back to 8 hours');
  assert.equal(parseNightBonusSettings(html('<p>No night bonus here</p>')), null);
  assert.equal(parseNightBonusSettings(null), null);
});

function memoryStorage() {
  const values = new Map();
  return { get length() { return values.size; }, key: (index) => [...values.keys()][index] ?? null, getItem: (key) => (values.has(key) ? values.get(key) : null), setItem: (key, value) => values.set(key, String(value)), removeItem: (key) => values.delete(key) };
}

test('loads your night bonus once per 12 hours, falling back to the world setting', async () => {
  const storage = memoryStorage();
  let time = 0;
  const requests = [];
  let page = `<html><body>${settingsHtml}</body></html>`;
  let configs = 0;
  const options = (world) => ({
    storage, world, DOMParser, now: () => time, settingsUrl: '/game.php?screen=settings&mode=settings',
    send: async (url) => { requests.push(url); return { ok: true, text: async () => page }; },
    loadConfig: async () => { configs += 1; return { night: { active: 1, start_hour: 0, end_hour: 8 } }; },
  });
  const loader = createNightBonusLoader(options('en158'));
  assert.deepEqual(await loader.load(), { active: true, startHour: 2, endHour: 10, source: 'player' });
  time = 11 * 3600000;
  await loader.load();
  assert.equal(requests.length, 1, 'cached');
  time = 13 * 3600000;
  page = '<html><body><p>Settings without a night bonus choice</p></body></html>';
  assert.deepEqual(await loader.load(), { active: true, startHour: 0, endHour: 8, defenceFactor: null, source: 'world' });
  assert.equal(requests.length, 2);
  assert.equal(configs, 1);
  await loader.load({ refresh: true });
  assert.equal(requests.length, 3);
  const failing = createNightBonusLoader({ ...options('en159'), send: async () => ({ ok: false, status: 503 }) });
  await assert.rejects(failing.load(), /Settings page request failed \(503\)/);
});
