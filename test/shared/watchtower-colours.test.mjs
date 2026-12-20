import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Window } from 'happy-dom';
import { readIncomingCommands } from '../../src/shared/incomings.mjs';
import { WATCHTOWER_CATEGORIES, WATCHTOWER_STYLE_ID, applyWatchtowerColours, watchtowerCategory } from '../../src/shared/watchtower-colours.mjs';

const fixtureHtml = await readFile(new URL('../fixtures/watchtower-highlight/incomings.html', import.meta.url), 'utf8');

function page() {
  const window = new Window({ url: 'https://en158.example/game.php?screen=overview_villages&mode=incomings' });
  window.document.body.innerHTML = fixtureHtml;
  return window.document;
}

test('sorts each attack into one category', () => {
  assert.equal(watchtowerCategory({ size: 'large', pending: false }), 'large');
  assert.equal(watchtowerCategory({ size: null, pending: true }), 'pending');
  assert.equal(watchtowerCategory({ size: null, pending: false }), 'unknown');
  assert.deepEqual(WATCHTOWER_CATEGORIES.map((category) => [category.id, Boolean(category.color)]), [['small', true], ['medium', true], ['large', true], ['pending', false], ['unknown', false]]);
});

test('marks attack rows, counts them and writes the styles once', () => {
  const document = page();
  const table = document.getElementById('incomings_table');
  const commands = readIncomingCommands(document);
  const result = applyWatchtowerColours(document, table, commands);
  applyWatchtowerColours(document, table, commands);
  assert.deepEqual(result.counts, { small: 4, medium: 0, large: 0, pending: 99, unknown: 0 });
  assert.equal(result.attacks, 103);
  assert.equal(table.querySelectorAll('tr[data-watchtower-size="small"]').length, 4);
  assert.equal(document.querySelectorAll(`#${WATCHTOWER_STYLE_ID}`).length, 1);
  assert.match(document.getElementById(WATCHTOWER_STYLE_ID).textContent, /tr\[data-watchtower-size="large"\] > td \{ background-color: hsl\(0, 75%, 74%\) !important/);
});

test('leaves support rows alone and clears old marks', () => {
  const document = page();
  const table = document.getElementById('incomings_table');
  for (const image of table.querySelectorAll('img[src*="/command/attack_small"]')) image.src = image.src.replace('attack_small', 'support');
  for (const element of table.querySelectorAll('.commandicon-wt')) element.classList.remove('commandicon-wt');
  const commands = readIncomingCommands(document);
  commands[0].row.setAttribute('data-watchtower-noble', '');
  const result = applyWatchtowerColours(document, table, commands);
  assert.equal(result.attacks, 99);
  assert.equal(result.counts.unknown, 99);
  assert.equal(result.nobles, 0);
  assert.equal(table.querySelectorAll('tr[data-watchtower-size]').length, 99);
  assert.equal(table.querySelectorAll('tr[data-watchtower-noble]').length, 0);
});

test('marks a nobleman', () => {
  const document = page();
  const table = document.getElementById('incomings_table');
  const commands = readIncomingCommands(document);
  commands[2].watchtower.noble = true;
  assert.equal(applyWatchtowerColours(document, table, commands).nobles, 1);
  assert.equal(table.querySelector('tr[data-watchtower-noble]'), commands[2].row);
});
