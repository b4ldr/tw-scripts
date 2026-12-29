import test from 'node:test';
import assert from 'node:assert/strict';
import { Window } from 'happy-dom';
import { SCRIPTS, quickbarCode, quickbarTarget, readStableIndex, readVersion, renderLanding, stableLink } from '../../site/landing.mjs';

function page(url = 'https://b4ldr.github.io/tw-scripts/') {
  const window = new Window({ url });
  window.document.body.innerHTML = '<div id="scripts"></div>';
  return window;
}

const stableIndex = { 'farm-shaper': { latest: '1.2.2', approved: '1.2.1', stable: '1.2.1' }, 'support-distance': { latest: '0.5.3', approved: null, stable: '0.5.3' } };
const versionFetcher = async (url) => (String(url).endsWith('stable/index.json')
  ? { ok: true, json: async () => stableIndex }
  : { ok: true, text: async () => (String(url).includes('farm-shaper') ? '// Version: 1.2.3\n(() => {})();' : 'no banner') });

test('lists every script with a quickbar code pointing at this site', async () => {
  const window = page();
  await renderLanding(window, { fetcher: versionFetcher });
  const cards = [...window.document.querySelectorAll('.script')];
  assert.equal(cards.length, SCRIPTS.length);
  const farm = window.document.getElementById('farm-shaper');
  assert.equal(farm.querySelector('input').value, "javascript:$.getScript('https://b4ldr.github.io/tw-scripts/stable/farm-shaper/farm-shaper.js');", 'stable (approved) by default');
  assert.equal(farm.querySelector('.code-label').textContent, 'Quickbar code: stable (now 1.2.1, approved)');
  assert.equal(farm.querySelector('[data-latest]').textContent, 'Latest code (1.2.3)');
  assert.equal(farm.querySelector('[data-latest]').getAttribute('href'), 'https://b4ldr.github.io/tw-scripts/js/scripts/farm-shaper/farm-shaper.js');
  assert.equal(farm.querySelector('[data-stable] a').textContent, 'Stable 1.2.1, approved');
  assert.equal(farm.querySelector('[data-stable] a').getAttribute('href'), 'https://b4ldr.github.io/tw-scripts/stable/farm-shaper/farm-shaper.js');
  assert.equal(farm.querySelector('.links a').getAttribute('href'), 'https://b4ldr.github.io/tw-scripts/test-site/farm-shaper-test.html');
  assert.equal(farm.querySelector('.badge-stage').textContent, 'Alpha');
  assert.match(farm.querySelector('.badge-safe').textContent, /Does not change/);
  const renamer = window.document.getElementById('village-renamer');
  assert.equal(renamer.querySelector('h2').textContent, 'Village Renamer');
  assert.match(renamer.querySelector('input').value, /js\/scripts\/village-renamer\/village-renamer\.js/);
  assert.equal(renamer.querySelector('.badge-stage').textContent, 'Alpha');
  assert.match(renamer.querySelector('.badge-changes').textContent, /Changes the game/);
  assert.equal(renamer.querySelector('[data-latest]').textContent, 'Latest code');
  assert.equal(renamer.querySelector('[data-stable]').textContent, 'No release yet');
  assert.deepEqual(SCRIPTS.map((script) => script.id), ['farm-shaper', 'support-distance', 'watchtower-highlight', 'incoming-tagger', 'relic-planner', 'village-renamer', 'nukes-to-clear']);
  const nukes = window.document.getElementById('nukes-to-clear');
  assert.match(nukes.querySelector('.badge-safe').textContent, /Does not change/);
  for (const label of ['Units', 'Wall', 'Nuke', 'Save nuke', 'Boost wall', 'Night bonus', 'Defence buffs', 'Wall effectiveness', 'Flag', 'Verbose']) assert.ok(nukes.querySelector('.steps').textContent.includes(label), label);
  const support = window.document.getElementById('support-distance');
  assert.equal(support.querySelector('input').value, "javascript:$.getScript('https://b4ldr.github.io/tw-scripts/stable/support-distance/support-distance.js');", 'no version in the stable code');
  assert.equal(support.querySelector('.code-label').textContent, 'Quickbar code: stable (now 0.5.3, not approved yet)');
  assert.equal(renamer.querySelector('.code-label').textContent, 'Quickbar code: latest code (no stable release yet)');
  assert.match(support.querySelector('.badge-safe').textContent, /Does not change/);
  assert.equal(support.querySelector('.links a').getAttribute('href'), 'https://b4ldr.github.io/tw-scripts/test-site/support-distance-test.html');
  assert.equal(support.querySelector('[data-stable] a').textContent, 'Stable 0.5.3, not approved yet');
  assert.equal(support.querySelector('[data-stable] a').getAttribute('href'), 'https://b4ldr.github.io/tw-scripts/stable/support-distance/support-distance.js');
  assert.match(support.querySelector('.steps').textContent, /Red above \(fields\)/);
  assert.match(support.querySelector('.steps').textContent, /Relative to this village/);
  const watchtower = window.document.getElementById('watchtower-highlight');
  assert.match(watchtower.querySelector('input').value, /js\/scripts\/watchtower-highlight\/watchtower-highlight\.js/);
  assert.match(watchtower.querySelector('.badge-safe').textContent, /Does not change/);
  assert.equal(watchtower.querySelector('.links a').getAttribute('href'), 'https://b4ldr.github.io/tw-scripts/test-site/watchtower-highlight-test.html');
  assert.match(watchtower.querySelector('.steps').textContent, /Not seen yet/);
  const tagger = window.document.getElementById('incoming-tagger');
  assert.match(tagger.querySelector('input').value, /js\/scripts\/incoming-tagger\/incoming-tagger\.js/);
  assert.match(tagger.querySelector('.badge-changes').textContent, /Changes the game/);
  assert.equal(tagger.querySelector('.links a').getAttribute('href'), 'https://b4ldr.github.io/tw-scripts/test-site/incoming-tagger-test.html');
  for (const label of ['Sort by village, then arrival', 'Game order', 'Incoming Tagger', 'Settings', 'Edit', 'Add category', 'Save category', 'Tag…', 'Remove [SNIPE]', 'night bonus', 'Default categories']) assert.ok(tagger.querySelector('.steps').textContent.includes(label), label);
  for (const card of cards) {
    const steps = [...card.querySelectorAll('.steps li')];
    assert.ok(steps.length >= 5, `${card.id} has how-to steps`);
    assert.equal(card.querySelector('.steps summary').textContent, 'How to use');
  }
  assert.match(farm.querySelector('.steps').textContent, /last tab holds the first attack/);
  assert.match(farm.querySelector('.steps').textContent, /Allow pop-ups/);
});

test('the toggle switches every code to bleeding edge and back, and is remembered', async () => {
  const window = page();
  await renderLanding(window, { fetcher: versionFetcher });
  const farm = () => window.document.querySelector('#farm-shaper input').value;
  const radio = (value) => window.document.querySelector(`.channel input[value="${value}"]`);
  assert.ok(radio('stable').checked);
  assert.match(farm(), /stable\/farm-shaper\/farm-shaper\.js/);
  radio('latest').checked = true;
  radio('latest').dispatchEvent(new window.Event('change'));
  assert.match(farm(), /js\/scripts\/farm-shaper\/farm-shaper\.js/);
  assert.equal(window.document.querySelector('#farm-shaper .code-label').textContent, 'Quickbar code: bleeding edge (latest code, not approved)');
  assert.equal(window.localStorage.getItem('tw-scripts-channel'), 'latest');

  const again = page();
  again.localStorage.setItem('tw-scripts-channel', 'latest');
  await renderLanding(again, { fetcher: versionFetcher });
  assert.ok(again.document.querySelector('.channel input[value="latest"]').checked);
  assert.match(again.document.querySelector('#farm-shaper input').value, /js\/scripts\/farm-shaper\//);
});

test('picks the quickbar target per channel', () => {
  const base = 'https://example.test/';
  const script = { id: 'x', path: 'js/scripts/x/x.js' };
  assert.deepEqual(quickbarTarget(script, 'latest', { latest: '1.0.0', approved: '1.0.0', stable: '1.0.0' }, base).url, 'https://example.test/js/scripts/x/x.js');
  assert.equal(quickbarTarget(script, 'stable', { latest: '1.0.1', approved: '1.0.0', stable: '1.0.0' }, base).url, 'https://example.test/stable/x/x.js');
  assert.equal(quickbarTarget(script, 'stable', { latest: '1.0.1', approved: null, stable: '1.0.1' }, base).url, 'https://example.test/stable/x/x.js');
  assert.equal(quickbarTarget(script, 'stable', undefined, base).url, 'https://example.test/js/scripts/x/x.js');
});

test('builds codes relative to wherever the page is served from', async () => {
  const window = page('http://127.0.0.1:8000/index.html');
  await renderLanding(window, { fetcher: null });
  assert.equal(window.document.querySelector('#village-renamer input').value, quickbarCode('http://127.0.0.1:8000/js/scripts/village-renamer/village-renamer.js'));
});

test('copies the code with the clipboard API and reports the result', async () => {
  const window = page();
  const copied = [];
  Object.defineProperty(window.navigator, 'clipboard', { value: { writeText: async (text) => { copied.push(text); } }, configurable: true });
  await renderLanding(window, { fetcher: null });
  const card = window.document.getElementById('farm-shaper');
  card.querySelector('[data-copy]').click();
  await new Promise(setImmediate);
  assert.deepEqual(copied, [card.querySelector('input').value]);
  assert.match(card.querySelector('.copy-status').textContent, /Copied/);

  Object.defineProperty(window.navigator, 'clipboard', { value: { writeText: async () => { throw new Error('denied'); } }, configurable: true });
  window.document.execCommand = () => false;
  card.querySelector('[data-copy]').click();
  await new Promise(setImmediate);
  assert.match(card.querySelector('.copy-status').textContent, /Copy failed/);
});

test('links the stable release, and copes without releases', async () => {
  const base = 'https://example.test/site/';
  assert.deepEqual(stableLink('x', { latest: '2.0.0', approved: '1.0.0', stable: '1.0.0' }, base), { href: 'https://example.test/site/stable/x/x.js', text: 'Stable 1.0.0, approved', version: '1.0.0', note: 'approved' });
  assert.deepEqual(stableLink('x', { latest: '2.0.0', approved: null, stable: '2.0.0' }, base), { href: 'https://example.test/site/stable/x/x.js', text: 'Stable 2.0.0, not approved yet', version: '2.0.0', note: 'not approved yet' });
  assert.equal(stableLink('x', undefined, base), null);
  assert.equal(await readStableIndex(async () => ({ ok: false }), 'x'), null);
  assert.equal(await readStableIndex(async () => { throw new Error('offline'); }, 'x'), null);
  const window = page();
  await renderLanding(window, { fetcher: async (url) => (String(url).endsWith('.json') ? { ok: false } : { ok: true, text: async () => '// Version: 1.0.0' }) });
  for (const slot of window.document.querySelectorAll('[data-stable]')) assert.equal(slot.textContent, 'No release yet');
});

test('reads the version banner and tolerates failures', async () => {
  assert.equal(await readVersion(versionFetcher, 'x/farm-shaper.js'), '1.2.3');
  assert.equal(await readVersion(async () => ({ ok: false }), 'x'), null);
  assert.equal(await readVersion(async () => { throw new Error('offline'); }, 'x'), null);
});
