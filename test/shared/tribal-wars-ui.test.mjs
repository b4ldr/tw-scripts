import test from 'node:test';
import assert from 'node:assert/strict';
import { dialogStyles } from '../../src/shared/tribal-wars-ui.mjs';

test('gives a dialog an opaque, scrollable box and a backdrop', () => {
  const css = dialogStyles('nukes-to-clear', 'nukes-to-clear', { width: 900 });
  const box = css.match(/#nukes-to-clear \{([^}]*)\}/)[1];
  for (const rule of ['width: min(900px, calc(100vw - 24px))', 'overflow: auto', 'background: #f4e4bc']) assert.ok(box.includes(rule), rule);
  assert.match(css, /#nukes-to-clear\.nukes-to-clear-native-dialog \{ position: fixed;/);
  assert.match(css, /#nukes-to-clear::backdrop \{ background: rgba\(0, 0, 0, 0\.5\); \}/);
  assert.throws(() => dialogStyles('bad id', 'x'), /valid dialog ID/);
});
