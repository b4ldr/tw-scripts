import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Window } from 'happy-dom';
import { createSampleSuggestions, loadSampleVillages, parseSampleVillages, renderSampleOverview } from '../test-site/sample-villages.mjs';
import { extractVillages } from '../src/scripts/village-renamer/villages.mjs';
import { mountMockBulk } from '../test-site/mock-bulk.mjs';
import { proposeNames } from '../src/scripts/village-renamer/naming.mjs';

test('parses the complete real-name fixture with stable synthetic IDs', () => {
  const text = readFileSync(new URL('./fixtures/village-renamer/village_names.txt', import.meta.url), 'utf8');
  const villages = parseSampleVillages(text);
  const names = text.split(/\r?\n/).map((name) => name.trim()).filter(Boolean);
  assert.ok(villages.length > 250);
  assert.deepEqual(villages.map((village) => village.name), names);
  assert.equal(new Set(villages.map((village) => village.id)).size, villages.length);
  assert.deepEqual(parseSampleVillages(text), villages);
});

test('renders names as text in overview markup understood by the extractor', () => {
  const window = new Window();
  const container = window.document.createElement('tbody');
  const villages = parseSampleVillages('0001 J\u00f6tunheimr\nBonus village\nBonus village\n<script>\n');
  renderSampleOverview(window.document, container, villages);
  assert.deepEqual(extractVillages(container), villages.map(({ id, name, coordinates }) => ({ id, name, coordinates })));
  assert.equal(container.querySelectorAll('script').length, 0);
});

test('reports an unavailable or empty fixture', async () => {
  await assert.rejects(loadSampleVillages(async () => ({ ok: false })), /Could not load/);
  await assert.rejects(loadSampleVillages(async () => ({ ok: true, text: async () => ' \n' })), /empty/);
});

test('provides distinct sample suggestions and valid previews for both unique modes', () => {
  const text = readFileSync(new URL('./fixtures/village-renamer/village_names.txt', import.meta.url), 'utf8');
  const villages = parseSampleVillages(text);
  const names = createSampleSuggestions(villages);
  assert.equal(names.length, villages.length);
  assert.equal(new Set(names.map((name) => name.toLocaleLowerCase())).size, villages.length);
  for (const numbered of [false, true]) {
    const proposals = proposeNames(villages, { mode: 'unique', names, numbered });
    assert.equal(proposals.length, villages.length);
    assert.ok(proposals.every((village) => village.proposedName.length <= 32));
  }
});

test('runs the bulk simulator against the full fixture without a network request', async () => {
  const text = readFileSync(new URL('./fixtures/village-renamer/village_names.txt', import.meta.url), 'utf8');
  const villages = parseSampleVillages(text);
  const window = new Window({ url: 'http://localhost:8765/test-site/bulk-test.html' });
  window.document.body.innerHTML = '<select id="mock-outcome"><option value="server">Server failure</option></select><table><tbody id="mock-state"></tbody><tbody id="sample-villages"></tbody></table>';
  renderSampleOverview(window.document, window.document.querySelector('#sample-villages'), villages);
  window.fetch = () => { throw new Error('Unexpected network request'); };
  let confirmed = 0;
  const { panel, section } = mountMockBulk(window.document, { confirm: (changes) => { confirmed = changes.length; return true; }, wait: async () => {} });
  section.querySelector('[data-apply]').click();
  await new Promise(setImmediate);
  assert.equal(confirmed, villages.length);
  assert.match(section.querySelector('[data-result]').textContent, /unconfirmed result/);
  const results = [...section.querySelectorAll('[data-results] li')].map((item) => item.textContent);
  assert.equal(results.length, villages.length);
  assert.match(results[0], /: renamed$/);
  assert.match(results[1], /: unconfirmed/);
  assert.match(results[2], /: pending$/);
  assert.equal(panel.querySelectorAll(':scope > table tbody tr').length, villages.length);
});