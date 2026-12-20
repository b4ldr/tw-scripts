import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Window } from 'happy-dom';
import { PANEL_ID } from '../../../src/scripts/incomings-dashboard/dashboard-ui.mjs';
import { runIncomingsDashboard } from '../../../src/scripts/incomings-dashboard/incomings-dashboard.mjs';

const fixtureHtml = await readFile(new URL('../../fixtures/watchtower-highlight/incomings.html', import.meta.url), 'utf8');
const settingsHtml = await readFile(new URL('../../fixtures/incomings-dashboard/settings-night-bonus.html', import.meta.url), 'utf8');

function page(url, gameData) {
  const window = new Window({ url });
  window.document.body.innerHTML = fixtureHtml;
  window.game_data = gameData;
  window.csrf_token = 'test-token';
  return window;
}

test('mounts on the incoming overview and renames through fetch with the page token and village', async () => {
  const window = page('https://en158.example/game.php?village=1814&screen=overview_villages&mode=incomings', { world: 'en158', screen: 'overview_villages', mode: 'incomings', village: { id: 1814, x: 1, y: 1 } });
  const requests = [];
  const settingsPage = `<html><body><form>${settingsHtml.replace('value="2" selected', 'value="2"').replace('value="22" >', 'value="22" selected>').replace('02:00-10:00', '22:00-06:00')}</form></body></html>`;
  window.fetch = async (url, options) => {
    requests.push({ url, options });
    return String(url).includes('screen=settings') ? { ok: true, text: async () => settingsPage } : { ok: true, json: async () => ({}) };
  };
  const dashboard = runIncomingsDashboard(window);
  assert.ok(window.document.getElementById(PANEL_ID));
  await dashboard.ready;
  assert.deepEqual(requests.map((request) => request.url), ['https://en158.example/game.php?village=1814&mode=settings&screen=settings'], 'only your settings page');
  assert.equal(requests[0].options.credentials, 'same-origin');
  assert.deepEqual(dashboard.state.night, { active: true, startHour: 22, endHour: 6, source: 'player' });
  assert.equal(dashboard.state.last.counts.night, 15);
  runIncomingsDashboard(window);
  assert.equal(requests.length, 1, 'your night bonus is cached');
  requests.length = 0;
  await dashboard.tag(dashboard.state.last.attacks[0].id, 'add:dodge');
  assert.equal(requests.length, 1);
  assert.match(requests[0].url, /^\/game\.php\?village=1814&screen=info_command&ajaxaction=edit_other_comment&id=\d+$/);
  assert.equal(requests[0].options.credentials, 'same-origin');
  assert.match(requests[0].options.body.toString(), /&h=test-token$/);
  window.document.querySelector(`#${PANEL_ID} [data-action="sort"]`).click();
  assert.equal(JSON.parse(window.localStorage.getItem('incomings-dashboard:v1:en158')).sorted, true, 'settings are kept per world');
});

test('opens the incoming attacks from other pages, keeping the village and sitter context', () => {
  const window = page('https://en158.example/game.php?village=1814&t=99&screen=overview', { screen: 'overview' });
  let destination = null;
  window.location.assign = (url) => { destination = url; };
  assert.equal(runIncomingsDashboard(window), null);
  assert.equal(destination, 'https://en158.example/game.php?village=1814&t=99&mode=incomings&subtype=attacks&screen=overview_villages');
  assert.equal(window.document.getElementById(PANEL_ID), null);
});

test('needs the game data of the current village', () => {
  const window = page('https://en158.example/game.php?village=1814&screen=overview_villages&mode=incomings', undefined);
  assert.throws(() => runIncomingsDashboard(window), /game data is unavailable/);
});
