import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Window } from 'happy-dom';
import { extractJsonArrayAfter, isRelicsPage, parseRelicInventory, readRelicSlots, readRelicStatCatalogue, relicBuffs, relicState, statTemplate, statValue } from '../../src/shared/relics.mjs';

const html = await readFile(new URL('../fixtures/relic-planner/relic_inventory.html', import.meta.url), 'utf8');

function page(source = html) {
  const window = new Window({ url: 'https://en158.example/game.php?village=1234&screen=relic_system&mode=inventory' });
  window.document.write(source);
  return window.document;
}

test('reads the whole inventory from the page and from its HTML text', () => {
  const relics = parseRelicInventory(page());
  assert.equal(relics.length, 99);
  assert.equal(parseRelicInventory(html).length, 99);
  const first = relics[0];
  assert.equal(first.id, '1');
  assert.equal(first.name, 'Superior Backpack');
  assert.equal(first.quality, 'superior');
  assert.equal(first.range, 3);
  assert.equal(first.villageId, null);
  assert.equal(first.mainStat.name, '-8% Barracks Recruit Costs');
  assert.deepEqual(first.subStats.map((stat) => stat.id), ['12', '43']);
});

test('ranges follow quality: Shoddy and Sturdy 2, Enhanced and Superior 3, Renowned 4', () => {
  const ranges = new Map(parseRelicInventory(html).map((relic) => [relic.quality, relic.range]));
  assert.deepEqual(Object.fromEntries(ranges), { superior: 3, refined: 3, polished: 2, renowned: 4, shoddy: 2 });
});

test('reads the world stat list from the filter options', () => {
  const catalogue = readRelicStatCatalogue(page());
  assert.equal(catalogue.size, 38, 'en158 has no archer stats');
  assert.equal(catalogue.get('3'), 'Axeman: +x% offense and defense power');
  assert.equal(catalogue.get('24'), 'Axeman: +x% attack power');
  assert.equal(catalogue.get('26'), 'Light cavalry: +x% attack power');
  assert.equal(catalogue.has('4'), false);
});

test('maps main stats to the stat with the same wording', () => {
  const document = page();
  const catalogue = readRelicStatCatalogue(document);
  const relics = parseRelicInventory(document);
  assert.deepEqual(relicBuffs(relics[0], catalogue), [
    { id: '19', value: 8, main: true, name: '-8% Barracks Recruit Costs' },
    { id: '12', value: 4, main: false, name: '+4% Workshop Recruit Speed' },
    { id: '43', value: 4, main: false, name: '+4% Academy Recruit Speed' },
  ]);
  assert.ok(relics.every((relic) => !relicBuffs(relic, catalogue)[0].id.startsWith('main:')), 'every main stat is in the stat list');
  assert.equal(relicBuffs({ mainStat: { name: '+5% unknown power' }, subStats: [] }, catalogue)[0].id, 'main:+x% unknown power');
});

test('classifies relics: 75 free, 10 active, 14 inactive after a conquest (6 captured)', () => {
  const counts = {};
  for (const relic of parseRelicInventory(html)) {
    const { state, captured } = relicState(relic);
    const key = captured ? 'captured' : state;
    counts[key] = (counts[key] ?? 0) + 1;
  }
  assert.deepEqual(counts, { free: 75, equipped: 10, inactive: 8, captured: 6 });
});

test('relic states: trade, inactive, locked, cooldown, equipped, free', () => {
  const base = { villageId: '1', tradeOfferId: null, inactiveUntil: null, lockedState: null, cooldown: null, equippedAt: '2026-12-01' };
  assert.deepEqual(relicState({ ...base, tradeOfferId: '9' }), { state: 'trade' });
  assert.deepEqual(relicState({ ...base, inactiveUntil: '1:00:00' }), { state: 'inactive', captured: false });
  assert.deepEqual(relicState({ ...base, inactiveUntil: '1:00:00', equippedAt: null }), { state: 'inactive', captured: true });
  assert.deepEqual(relicState({ ...base, lockedState: 'Locked, loyalty is below 100.' }), { state: 'locked' });
  assert.deepEqual(relicState({ ...base, cooldown: '3:00:00' }), { state: 'cooldown' });
  assert.deepEqual(relicState(base), { state: 'equipped' });
  assert.deepEqual(relicState({ ...base, villageId: null }), { state: 'free' });
});

test('stat labels and values', () => {
  assert.equal(statTemplate('-6% Stable Recruit Costs'), '-x% Stable Recruit Costs');
  assert.equal(statTemplate('Axeman: +2% offense and defense power'), 'Axeman: +x% offense and defense power');
  assert.equal(statValue('-6% Stable Recruit Costs'), 6);
  assert.equal(statValue('+2.5% wood production'), 2.5);
  assert.equal(statValue('no number'), 0);
});

test('extracts a JSON array, ignoring brackets inside strings', () => {
  assert.equal(extractJsonArrayAfter('x.init(\n [{"a":"]","b":[1,[2]]}], 5);', 'x.init('), '[{"a":"]","b":[1,[2]]}]');
  assert.equal(extractJsonArrayAfter('x.init([{"a":"\\"]"}])', 'x.init('), '[{"a":"\\"]"}]');
  assert.equal(extractJsonArrayAfter('nothing here', 'x.init('), null);
  assert.equal(extractJsonArrayAfter('x.init([1, 2', 'x.init('), null);
});

test('says where to go when the inventory is not on the page', () => {
  assert.throws(() => parseRelicInventory('<p>no relics</p>'), /Open the relics page, Inventory tab/);
});

test('the Inventory tab is the relics page', () => {
  const at = (search) => ({ pathname: '/game.php', search });
  assert.equal(isRelicsPage(at('?screen=relic_system')), true);
  assert.equal(isRelicsPage(at('?screen=relic_system&mode=inventory')), true);
  assert.equal(isRelicsPage(at('?screen=relic_system&mode=overview')), false);
  assert.equal(isRelicsPage(at('?screen=map')), false);
});

test('reads your relic slots from the Overview tab, leaving out locked ones', async () => {
  const overview = await readFile(new URL('../fixtures/relic-planner/relic_overview.html', import.meta.url), 'utf8');
  assert.equal(readRelicSlots(page(overview)), 10, 'the saved page: 10 slots, all used');
  const slot = (kind) => `<div class="relic-slot${kind}"></div>`;
  assert.equal(readRelicSlots(page(`<div id="relic_slots">${slot(' used')}${slot('')}${slot(' locked')}${slot(' locked')}</div>`)), 2, 'used and empty slots count, locked ones do not');
  assert.equal(readRelicSlots(page('<div id="relic_slots"></div>')), null, 'no slots: unknown');
  assert.equal(readRelicSlots(page(html)), null, 'the Inventory tab has no slots');
});
