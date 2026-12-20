import test from 'node:test';
import assert from 'node:assert/strict';
import { Window } from 'happy-dom';
import { parseVillageAnchor } from '../../src/shared/village-anchor.mjs';

function element(html) {
  const window = new Window();
  window.document.body.innerHTML = html;
  return window.document.body.firstElementChild;
}

test('reads the village ID, owner ID, label and the last coordinates in the link', () => {
  const row = element('<div><span class="village_anchor" data-player="7" data-id="11933"><a href="#">0000 Jorvik (100|200) (Player) (432|412) K44</a></span></div>');
  assert.deepEqual(parseVillageAnchor(row), { id: '11933', playerId: '7', label: '0000 Jorvik (100|200) (Player) (432|412) K44', x: 432, y: 412, coord: '432|412' });
  assert.equal(parseVillageAnchor(row.firstElementChild).id, '11933');
});

test('returns null without an anchor or coordinates', () => {
  assert.equal(parseVillageAnchor(element('<div>From this village</div>')), null);
  assert.equal(parseVillageAnchor(element('<span class="village_anchor"><a>No coordinates</a></span>')), null);
  assert.equal(parseVillageAnchor(null), null);
});
