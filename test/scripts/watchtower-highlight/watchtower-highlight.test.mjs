import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Window } from 'happy-dom';
import { readIncomingCommands } from '../../../src/shared/incomings.mjs';
import { CATEGORIES, PANEL_ID, applyHighlights, attackCategory } from '../../../src/scripts/watchtower-highlight/highlight-ui.mjs';
import { highlightIncomings, isIncomingsPage, runWatchtowerHighlight } from '../../../src/scripts/watchtower-highlight/watchtower-highlight.mjs';
import { addExampleSizes } from '../../../test-site/watchtower-highlight-mock.mjs';

const fixtureHtml = await readFile(new URL('../../fixtures/watchtower-highlight/incomings.html', import.meta.url), 'utf8');
const URL_INCOMINGS = 'https://en158.example/game.php?village=1814&screen=overview_villages&mode=incomings&type=unignored&subtype=attacks';

function page(url = URL_INCOMINGS, gameData = { world: 'en158', screen: 'overview_villages', mode: 'incomings' }) {
  const window = new Window({ url });
  window.document.body.innerHTML = fixtureHtml;
  window.game_data = gameData;
  window.fetch = () => assert.fail('Unexpected request');
  window.location.assign = (target) => assert.fail(`Unexpected navigation to ${target}`);
  return window;
}

const legend = (panel) => [...panel.querySelectorAll('[data-legend] li')].map((item) => item.textContent);
const marked = (document, category) => document.querySelectorAll(`#incomings_table tr[data-watchtower-size="${category}"]`).length;

test('sorts each attack into one category', () => {
  assert.equal(attackCategory({ size: 'large', pending: false }), 'large');
  assert.equal(attackCategory({ size: null, pending: true }), 'pending');
  assert.equal(attackCategory({ size: null, pending: false }), 'unknown');
  assert.deepEqual(CATEGORIES.map((category) => [category.id, Boolean(category.color)]), [['small', true], ['medium', true], ['large', true], ['pending', false], ['unknown', false]]);
});

test('colours the saved page and puts the legend outside the incoming form', () => {
  const window = page();
  const { panel, counts, attacks } = runWatchtowerHighlight(window);
  assert.equal(panel.nextElementSibling, window.document.getElementById('incomings_form'));
  assert.equal(attacks, 103);
  assert.deepEqual(counts, { small: 4, medium: 0, large: 0, pending: 99, unknown: 0 });
  assert.equal(panel.querySelector('p').textContent, 'Watchtower highlight: 103 incoming attacks on this page.');
  assert.deepEqual(legend(panel), ['Small (1–1000 troops): 4', 'Medium (1000–5000 troops): 0', 'Large (5000+ troops): 0', 'Not seen yet: 99', 'No watchtower intel: 0']);
  assert.match(panel.querySelector('[data-note]').textContent, /reload the page/);
  assert.equal(marked(window.document, 'small'), 4);
  assert.equal(window.document.querySelector('#incomings_table tr[data-watchtower-size="small"] input[type=checkbox]').name, 'id_1621634326');
  const styles = window.document.getElementById('watchtower-highlight-style').textContent;
  assert.match(styles, /tr\[data-watchtower-size="small"\] > td \{ background-color: hsl\(120, 65%, 78%\) !important/);
  assert.match(styles, /tr\[data-watchtower-size="medium"\] > td \{ background-color: hsl\(32, 95%, 72%\) !important/);
  assert.match(styles, /tr\[data-watchtower-size="large"\] > td \{ background-color: hsl\(0, 75%, 74%\) !important/);
  assert.doesNotMatch(styles, /pending/, 'attacks not seen yet keep the game colours');
});

test('colours medium and large attacks and marks a nobleman', () => {
  const window = page();
  addExampleSizes(window.document);
  const { panel, counts, nobles } = highlightIncomings(window.document);
  assert.deepEqual(counts, { small: 4, medium: 3, large: 3, pending: 93, unknown: 0 });
  assert.equal(nobles, 1);
  assert.equal(marked(window.document, 'medium'), 3);
  assert.equal(marked(window.document, 'large'), 3);
  assert.equal(window.document.querySelector('tr[data-watchtower-noble]').getAttribute('data-watchtower-size'), 'large');
  assert.deepEqual(legend(panel).slice(1, 3), ['Medium (1000–5000 troops): 3', 'Large (5000+ troops): 3']);
  assert.equal(legend(panel).at(-1), 'Nobleman: 1');
});

test('running it again clears old marks and keeps one panel', () => {
  const window = page();
  addExampleSizes(window.document);
  highlightIncomings(window.document);
  window.document.body.innerHTML = fixtureHtml;
  runWatchtowerHighlight(window);
  const { counts, nobles } = runWatchtowerHighlight(window);
  assert.equal(window.document.querySelectorAll(`#${PANEL_ID}`).length, 1);
  assert.equal(window.document.querySelectorAll('#watchtower-highlight-style').length, 1);
  assert.equal(nobles, 0);
  assert.equal(counts.large, 0);
  assert.equal(window.document.querySelectorAll('tr[data-watchtower-noble]').length, 0);
});

test('leaves support rows alone and explains a page without watchtower intel', () => {
  const window = page();
  const table = window.document.getElementById('incomings_table');
  for (const image of table.querySelectorAll('img[src*="/command/attack_small"]')) image.src = image.src.replace('attack_small', 'support');
  for (const element of table.querySelectorAll('.commandicon-wt')) element.classList.remove('commandicon-wt');
  const commands = readIncomingCommands(window.document);
  const result = applyHighlights(window.document, table, commands);
  assert.equal(result.attacks, 99);
  assert.equal(result.counts.unknown, 99);
  assert.equal(table.querySelectorAll('tr[data-watchtower-size]').length, 99);

  const { panel } = highlightIncomings(window.document);
  assert.match(panel.querySelector('[data-note]').textContent, /No watchtower intel on this page/);
  assert.equal(panel.querySelector('[data-legend] li[style]').textContent, 'Small (1–1000 troops): 0');
});

test('says when there are no incoming attacks', () => {
  const window = page();
  window.document.body.innerHTML = '<form id="incomings_form"><table id="incomings_table"><tr><th>Command (0)</th></tr></table></form>';
  const { panel } = runWatchtowerHighlight(window);
  assert.equal(panel.querySelector('p').textContent, 'Watchtower highlight: 0 incoming attacks on this page.');
  assert.equal(panel.querySelector('[data-note]').textContent, 'No incoming attacks on this page.');
});

test('recognises the incoming overview by URL or game data', () => {
  assert.equal(isIncomingsPage(page()), true);
  assert.equal(isIncomingsPage(page('https://en158.example/game.php?village=1814&screen=overview_villages')), true, 'mode remembered by the game');
  assert.equal(isIncomingsPage(page('https://en158.example/game.php?village=1814&screen=overview_villages', { screen: 'overview_villages', mode: 'units' })), false);
  assert.equal(isIncomingsPage(page('https://en158.example/game.php?screen=overview', { screen: 'overview' })), false);
});

test('opens the incoming attacks from other pages, keeping the village and sitter context', () => {
  const window = page('https://en158.example/game.php?village=1814&t=99&screen=overview', { screen: 'overview' });
  let destination = null;
  window.location.assign = (url) => { destination = url; };
  assert.equal(runWatchtowerHighlight(window), null);
  assert.equal(destination, 'https://en158.example/game.php?village=1814&t=99&mode=incomings&subtype=attacks&screen=overview_villages');
  assert.equal(window.document.getElementById(PANEL_ID), null);
});

test('explains when the table is missing', () => {
  const window = page();
  window.document.body.innerHTML = '<p>Nothing here</p>';
  assert.throws(() => runWatchtowerHighlight(window), /incoming commands table was not found/);
});
