import test from 'node:test';
import assert from 'node:assert/strict';
import { Window } from 'happy-dom';
import { addMapOverlay, fieldsInRange, focusMap } from '../../src/shared/map-overlay.mjs';

test('the fields in range are those within a straight-line distance: 13, 29 and 49 fields for ranges 2, 3 and 4', () => {
  assert.equal(fieldsInRange({ x: 500, y: 500 }, 2).length, 13);
  assert.equal(fieldsInRange({ x: 500, y: 500 }, 3).length, 29);
  assert.equal(fieldsInRange({ x: 500, y: 500 }, 4).length, 49);
  const fields = new Set(fieldsInRange({ x: 500, y: 500 }, 2).map(({ x, y }) => `${x}|${y}`));
  assert.ok(fields.has('502|500') && fields.has('501|501') && !fields.has('502|501'));
});

// A fake map with the hooks the overlay uses, and canvases whose context records the drawing.
function fakeMap() {
  const window = new Window();
  const drawn = [];
  window.HTMLCanvasElement.prototype.getContext = function getContext() {
    return { canvas: this, fillRect: (...args) => drawn.push(args) };
  };
  const appended = [];
  let reloads = 0;
  const original = function spawnSector() {};
  window.TWMap = {
    tileSize: [53, 38],
    map: { sectorSize: 5, scale: [53, 38], pixelByCoord: (x, y) => [x * 53, y * 38] },
    mapHandler: { spawnSector: original },
    reload: () => { reloads += 1; },
    focus: (x, y) => appended.push(['focus', x, y]),
  };
  const sector = (x, y) => ({ x, y, appendElement: (element, dx, dy) => appended.push([element, x, y, dx, dy]) });
  return { window, drawn, appended, sector, original, reloads: () => reloads };
}

test('draws on each sector as the game draws it, with field positions relative to the sector', () => {
  const { window, drawn, appended, sector, reloads } = fakeMap();
  const views = [];
  addMapOverlay(window, { id: 'test', draw: (context, view) => { views.push(view); context.fillRect(...view.toPixel(502, 501), ...view.field); } });
  assert.equal(reloads(), 1, 'the map is redrawn so the overlay shows straight away');
  window.TWMap.mapHandler.spawnSector({}, sector(500, 500));
  assert.deepEqual(views[0].sector, { x: 500, y: 500, size: 5 });
  assert.deepEqual(drawn, [[106, 38, 53, 38]]);
  const [canvas, , , dx, dy] = appended[0];
  assert.equal(canvas.className, 'tw-overlay-test');
  assert.deepEqual([canvas.width, canvas.height, dx, dy], [265, 190, 0, 0]);
});

test('adding the same overlay again replaces it, and remove puts the game\'s function back', () => {
  const { window, sector, original } = fakeMap();
  const calls = [];
  addMapOverlay(window, { id: 'test', draw: () => calls.push('first') });
  const second = addMapOverlay(window, { id: 'test', draw: () => calls.push('second') });
  window.TWMap.mapHandler.spawnSector({}, sector(500, 500));
  assert.deepEqual(calls, ['second']);
  second.remove();
  assert.equal(window.TWMap.mapHandler.spawnSector, original);
});

test('a drawing error never breaks the game\'s map', () => {
  const { window, sector } = fakeMap();
  addMapOverlay(window, { id: 'test', draw: () => { throw new Error('boom'); } });
  assert.doesNotThrow(() => window.TWMap.mapHandler.spawnSector({}, sector(500, 500)));
});

test('says so when there is no map, and centres the map when there is', () => {
  assert.throws(() => addMapOverlay(new Window(), { id: 'test', draw() {} }), /game map was not found/);
  const { window, appended } = fakeMap();
  assert.equal(focusMap(window, 510, 490), true);
  assert.deepEqual(appended, [['focus', 510, 490]]);
  assert.equal(focusMap(new Window(), 1, 1), false);
});
