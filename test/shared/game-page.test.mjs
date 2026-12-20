import test from 'node:test';
import assert from 'node:assert/strict';
import { ensureGameScreen, getGameScreenUrl, isGameScreen } from '../../src/shared/game-page.mjs';

test('matches only the requested game screen', () => {
  assert.equal(isGameScreen(new URL('https://example.test/game.php?village=1&screen=overview_villages'), 'overview_villages'), true);
  assert.equal(isGameScreen(new URL('https://example.test/game.php?screen=main'), 'overview_villages'), false);
  assert.equal(isGameScreen(new URL('https://example.test/other?screen=overview_villages'), 'overview_villages'), false);
  assert.equal(isGameScreen(new URL('https://example.test/game.php'), 'overview_villages'), false);
});

test('also matches required URL parameters such as the screen mode', () => {
  const units = new URL('https://example.test/game.php?village=1&screen=place&mode=units');
  assert.equal(isGameScreen(units, 'place', { mode: 'units' }), true);
  assert.equal(isGameScreen(new URL('https://example.test/game.php?screen=place'), 'place', { mode: 'units' }), false);
  assert.equal(isGameScreen(new URL('https://example.test/game.php?screen=place&mode=command'), 'place', { mode: 'units' }), false);
  units.assign = () => assert.fail('Unexpected navigation');
  assert.equal(ensureGameScreen({ location: units }, 'place', { mode: 'units' }), true);
});

test('redirects to the right mode of a screen', () => {
  const current = new URL('https://world.example/game.php?village=5&screen=place');
  let destination;
  current.assign = (url) => { destination = url; };
  assert.equal(ensureGameScreen({ location: current }, 'place', { mode: 'units' }), false);
  assert.equal(destination, 'https://world.example/game.php?village=5&mode=units&screen=place');
});

test('builds a clean game screen URL and preserves village and sitter context', () => {
  const current = new URL('https://world.example/game.php?village=123&t=sitter&screen=main&mode=prod&page=4#top');
  assert.equal(getGameScreenUrl(current, 'overview_villages'), 'https://world.example/game.php?village=123&t=sitter&screen=overview_villages');
  assert.equal(getGameScreenUrl(current, 'overview_villages', { mode: 'prod' }), 'https://world.example/game.php?village=123&t=sitter&mode=prod&screen=overview_villages');
});

test('redirects to the requested screen and returns false when navigation is needed', () => {
  const current = new URL('https://world.example/game.php?village=123&screen=main');
  let destination;
  current.assign = (url) => { destination = url; };
  assert.equal(ensureGameScreen({ location: current }, 'overview_villages'), false);
  assert.equal(destination, 'https://world.example/game.php?village=123&screen=overview_villages');
});

test('does not navigate when already on the requested screen', () => {
  const current = new URL('https://world.example/game.php?village=123&screen=overview_villages');
  current.assign = () => assert.fail('Unexpected navigation');
  assert.equal(ensureGameScreen({ location: current }, 'overview_villages'), true);
});

test('rejects invalid game screen names', () => {
  assert.throws(() => getGameScreenUrl(new URL('https://world.example/game.php'), '../other'), /valid game screen/);
});
