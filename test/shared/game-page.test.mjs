import test from 'node:test';
import assert from 'node:assert/strict';
import { isGameScreen } from '../../src/shared/game-page.mjs';

test('matches only the requested game screen', () => {
  assert.equal(isGameScreen(new URL('https://example.test/game.php?village=1&screen=overview_villages'), 'overview_villages'), true);
  assert.equal(isGameScreen(new URL('https://example.test/game.php?screen=main'), 'overview_villages'), false);
  assert.equal(isGameScreen(new URL('https://example.test/other?screen=overview_villages'), 'overview_villages'), false);
  assert.equal(isGameScreen(new URL('https://example.test/game.php'), 'overview_villages'), false);
});