import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Window } from 'happy-dom';
import { readIncomingCommands } from '../../../src/shared/incomings.mjs';
import { NIGHT_CATEGORY, matchAll, normalizeCategory } from '../../../src/scripts/incomings-dashboard/categories.mjs';
import { CATEGORY_ATTRIBUTE, GAP_CLASS, HIDDEN_ATTRIBUTE, VILLAGE_ROW_CLASS, clearTableView, formatArrival, formatGap, renderTable, writeCategoryStyles } from '../../../src/scripts/incomings-dashboard/table-view.mjs';
import { addExampleNobleTrain } from '../../../test-site/incomings-examples.mjs';

const fixtureHtml = await readFile(new URL('../../fixtures/watchtower-highlight/incomings.html', import.meta.url), 'utf8');

function setup() {
  const window = new Window({ url: 'https://en158.example/game.php?screen=overview_villages&mode=incomings' });
  window.document.body.innerHTML = fixtureHtml;
  addExampleNobleTrain(window.document);
  const document = window.document;
  const table = document.getElementById('incomings_table');
  for (const label of [...document.querySelectorAll('.quickedit-label')].filter((element) => /^Noble/.test(element.textContent))) label.textContent = `[NOBLE] ${label.textContent}`;
  const draw = ({ sorted, categories = [normalizeCategory({ id: 'nobles', tag: 'NOBLE' })], hide = () => false, night = { active: true, startHour: 22, endHour: 6 } }) => {
    const commands = readIncomingCommands(document);
    const attacks = commands.filter((command) => command.kind === 'attack');
    const matches = matchAll(categories, attacks, night);
    const visible = new Map(attacks.map((attack) => [attack, !hide(attack)]));
    renderTable(document, table, { commands, attacks, categories: [...categories, NIGHT_CATEGORY], matches, visible, sorted, arrivalColumn: 5 });
    return { commands, attacks };
  };
  return { document, table, draw };
}

const ids = (table) => [...table.querySelectorAll('.quickedit[data-id]')].map((element) => element.getAttribute('data-id'));

test('formats arrivals and gaps', () => {
  assert.equal(formatArrival(((19 * 60 + 47) * 60 + 53) * 1000 + 868), 'today 19:47:53:868');
  assert.equal(formatArrival(86400000 + 5), 'tomorrow 00:00:00:005');
  assert.equal(formatArrival(3 * 86400000), 'in 3 days 00:00:00:000');
  assert.equal(formatArrival(-1000), 'yesterday 23:59:59:000');
  assert.equal(formatArrival(null), '?');
  assert.equal(formatGap(80), '+80 ms');
  assert.equal(formatGap(2500), '+2.5 s');
  assert.equal(formatGap(3723000), '+1:02:03');
});

test('sorts by village, then arrival, with a header per village and gaps, then restores the game order', () => {
  const { table, draw, document } = setup();
  const original = ids(table);
  const { attacks } = draw({ sorted: true });
  const headers = [...table.querySelectorAll(`tr.${VILLAGE_ROW_CLASS}`)];
  assert.equal(headers.length, 11);
  assert.match(headers[0].textContent, /^Home \d+ \(\d+\|\d+\) K\d+ · \d+ attacks · first /);
  assert.equal(headers[0].cells[0].colSpan, 8);
  const rows = [...table.rows];
  for (const header of headers) {
    const group = [];
    for (let index = rows.indexOf(header) + 1; index < rows.length && rows[index].querySelector('.quickedit'); index += 1) group.push(attacks.find((attack) => attack.row === rows[index]));
    assert.ok(group.every((attack) => attack.target.label === group[0].target.label));
    assert.ok(group.every((attack, index) => index === 0 || attack.arrivesAt >= group[index - 1].arrivesAt), 'by arrival');
    assert.equal(group[0].row.querySelector(`.${GAP_CLASS}`), null, 'no gap on the first attack');
  }
  const train = [...table.querySelectorAll('tr')].filter((row) => /Noble \d\/4/.test(row.textContent) && row.querySelector('.quickedit'));
  assert.deepEqual(train.slice(1).map((row) => row.querySelector(`.${GAP_CLASS}`).textContent), ['+80 ms', '+170 ms', '+650 ms']);
  assert.match(headers.find((header) => header.textContent.startsWith('Home 030')).textContent, /· \[NOBLE\] 4 ·/);
  assert.ok(headers.some((header) => /· night bonus \d+ ·/.test(header.textContent)), 'night bonus counts per village');
  assert.match(table.rows[table.rows.length - 1].textContent, /select all/, 'the footer stays last');
  assert.equal(table.querySelectorAll(`tr[${CATEGORY_ATTRIBUTE}="nobles"]`).length, 4);

  draw({ sorted: false });
  assert.deepEqual(ids(table), original);
  assert.equal(table.querySelectorAll(`tr.${VILLAGE_ROW_CLASS}, .${GAP_CLASS}`).length, 0);
  assert.ok(document.body.innerHTML.length > 0);
});

test('hides rows, and a village header when all its rows are hidden', () => {
  const { table, draw } = setup();
  draw({ sorted: true, hide: (attack) => !attack.label.startsWith('[NOBLE]') });
  assert.equal(table.querySelectorAll(`tr[${HIDDEN_ATTRIBUTE}] .quickedit`).length, 99);
  const shownHeaders = [...table.querySelectorAll(`tr.${VILLAGE_ROW_CLASS}:not([${HIDDEN_ATTRIBUTE}])`)];
  assert.equal(shownHeaders.length, 1);
  assert.match(shownHeaders[0].textContent, /4 shown · \[NOBLE\] 4/);
  clearTableView(table);
  assert.equal(table.querySelectorAll(`[${HIDDEN_ATTRIBUTE}], [${CATEGORY_ATTRIBUTE}], tr.${VILLAGE_ROW_CLASS}`).length, 0);
});

test('category styles are replaced on each draw and skip categories without a colour', () => {
  const { document } = setup();
  writeCategoryStyles(document, [normalizeCategory({ id: 'a', color: '#123456' })]);
  writeCategoryStyles(document, [normalizeCategory({ id: 'b', color: '#abcdef' })]);
  const styles = document.querySelectorAll('#incomings-dashboard-rows-style');
  assert.equal(styles.length, 1);
  assert.match(styles[0].textContent, /tr\[data-incomings-category="b"\] > td \{ background-color: #abcdef !important; \}/);
  assert.doesNotMatch(styles[0].textContent, /"a"/);
  assert.match(styles[0].textContent, /tr\[data-incomings-hidden\] \{ display: none !important; \}/);
});
