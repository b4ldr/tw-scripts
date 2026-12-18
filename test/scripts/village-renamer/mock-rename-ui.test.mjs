import test from 'node:test';
import assert from 'node:assert/strict';
import { Window } from 'happy-dom';
import { mountGamePreview } from '../../../src/scripts/village-renamer/game-preview.mjs';
import { mountMockRename } from '../../../test-site/mock-rename-ui.mjs';

function createMock() {
  const window = new Window({ url: 'https://example.test/game.php' });
  window.document.body.innerHTML = `
    <span class="quickedit-vn" data-id="1"><span class="quickedit-label" data-text="First">First (430|414) K44</span></span>
    <span class="quickedit-vn" data-id="2"><span class="quickedit-label" data-text="Second">Second (406|505) K54</span></span>
    <span class="quickedit-vn" data-id="3"><span class="quickedit-label" data-text="Third">Third (407|505) K54</span></span>
  `;
  window.fetch = () => { throw new Error('Unexpected network request'); };
  const panel = mountGamePreview(window.document);
  const mock = mountMockRename(window.document, panel);
  return { window, panel, mock };
}

test('requires confirmation before changing any mock villages', async () => {
  const { window, mock } = createMock();
  let prompt;
  window.confirm = (text) => { prompt = text; return false; };
  mock.querySelector('[data-apply]').click();
  await new Promise(setImmediate);
  assert.match(prompt, /First -> Foobar/);
  assert.match(mock.querySelector('[data-result]').textContent, /cancelled/);
  assert.deepEqual([...window.document.querySelectorAll('.quickedit-label')].map((label) => label.getAttribute('data-text')), ['First', 'Second', 'Third']);
  assert.equal(mock.querySelector('[data-apply]').disabled, false);
});

test('confirmed mock success updates only the fixture and records original names', async () => {
  const { window, mock } = createMock();
  window.confirm = () => true;
  mock.querySelector('[data-apply]').click();
  await new Promise(setImmediate);
  assert.match(mock.querySelector('[data-result]').textContent, /Simulation complete/);
  assert.deepEqual([...window.document.querySelectorAll('.quickedit-label')].map((label) => label.getAttribute('data-text')), ['Foobar', 'Foobar', 'Foobar']);
  assert.match(mock.querySelector('[data-results]').textContent, /First -> Foobar: renamed/);
  assert.equal(mock.querySelector('[data-apply]').disabled, true);
});

test('server and network failures stop the mock and show unconfirmed and pending villages', async () => {
  for (const outcome of ['server', 'network']) {
    const { window, mock } = createMock();
    window.confirm = () => true;
    mock.querySelector('[data-outcome]').value = outcome;
    mock.querySelector('[data-apply]').click();
    await new Promise(setImmediate);
    assert.match(mock.querySelector('[data-result]').textContent, /Simulation stopped/);
    assert.deepEqual([...window.document.querySelectorAll('.quickedit-label')].map((label) => label.getAttribute('data-text')), ['Foobar', 'Second', 'Third']);
    assert.match(mock.querySelector('[data-results]').textContent, /Second -> Foobar: unconfirmed/);
    assert.match(mock.querySelector('[data-results]').textContent, /Third -> Foobar: pending/);
    assert.equal(mock.querySelector('[data-apply]').disabled, true);
  }
});