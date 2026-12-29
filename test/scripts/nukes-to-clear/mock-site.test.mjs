import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Window } from 'happy-dom';
import { mountNukesToClearMock } from '../../../test-site/nukes-to-clear-mock.mjs';

const fixtures = {
  overview: await readFile(new URL('../../fixtures/shared/village-overview.html', import.meta.url), 'utf8'),
  report: await readFile(new URL('../../fixtures/shared/scout-report.html', import.meta.url), 'utf8'),
};
const base = 'http://127.0.0.1:8000/test-site/nukes-to-clear-test.html';

function open(url = base) {
  const window = new Window({ url });
  window.document.body.innerHTML = '<div id="mock-page"></div>';
  window.fetch = () => assert.fail('Unexpected network request');
  return window;
}

test('counts the nukes for the saved village overview without contacting the game', async () => {
  const window = open();
  const mock = mountNukesToClearMock(window, { fixtures });
  assert.equal(mock.page, 'overview');
  const content = window.document.getElementById('mock-content');
  assert.ok(content.querySelector('#unit_overview_table'), 'shows the Units widget');
  assert.ok(content.querySelector('#show_effects'), 'and the Active effects widget');
  const spears = content.querySelectorAll('#unit_overview_table strong[data-count="spear"]');
  assert.equal(spears.length, 1, 'shows one group of units');
  assert.equal(spears[0].textContent, '37989');
  assert.equal(content.querySelector('script, link, style, #topContainer, #quickbar_outer'), null, 'leaves out the game\'s styles, scripts and bars');
  const counter = await mock.run();
  assert.match(counter.element.querySelector('h2').textContent, /Your village: Village 2116/);
  assert.equal(counter.count.result, 'cleared');
  assert.equal(counter.element.querySelector('form').elements['buff-spear'].value, '43', 'buffs from Active effects');
});

test('switches to the saved scout report and counts the enemy village', async () => {
  const window = open();
  mountNukesToClearMock(window, { fixtures });
  window.document.querySelector('[data-mock-page="report"]').click();
  assert.equal(window.game_data.screen, 'report');
  assert.ok(window.document.querySelector('#mock-content #attack_info_def_units'));
  window.document.getElementById('mock-run').click();
  await new Promise((resolve) => setTimeout(resolve, 0));
  const dialog = window.document.getElementById('nukes-to-clear');
  assert.match(dialog.querySelector('h2').textContent, /Enemy: Enemy village \(505\|497\)/);
  assert.match(dialog.querySelector('[data-headline]').textContent, /Cleared by nuke 1/);
});

test('refuses to run off the test hosts', () => {
  assert.throws(() => mountNukesToClearMock(open('https://en1.tribalwars.net/game.php'), { fixtures }), /runs only on localhost/);
});
