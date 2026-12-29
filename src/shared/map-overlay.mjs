import { gameMap } from './game-globals.mjs';
import { fieldDistance } from './coordinates.mjs';

// Drawing on the game map (screen=map). The map is built from sectors; this wraps the game's
// TWMap.mapHandler.spawnSector so each sector, when it is drawn, also gets a canvas with your overlay.
// Confirmed on a live map page (test/fixtures/relic-planner/map_config.html): TWMap.tileSize, TWMap.focus,
// TWMap.relics.quality_info. Unverified (the game's map.js; the same calls as community map scripts):
// TWMap.mapHandler.spawnSector(data, sector), sector.x / sector.y (the sector's top-left field),
// sector.appendElement(element, 0, 0), TWMap.map.sectorSize, TWMap.map.scale (field size in pixels),
// TWMap.map.pixelByCoord(x, y) and TWMap.reload().

export const MAP_SCREEN = 'map';

// Every field within `range` of `center` in a straight line (fieldDistance <= range).
export function fieldsInRange(center, range) {
  const fields = [];
  for (let x = center.x - range; x <= center.x + range; x += 1) {
    for (let y = center.y - range; y <= center.y + range; y += 1) {
      if (fieldDistance(center, { x, y }) <= range) fields.push({ x, y });
    }
  }
  return fields;
}

// Centres the map on a field (TWMap.focus, confirmed).
export function focusMap(window, x, y) {
  const map = gameMap(window);
  if (typeof map?.focus !== 'function') return false;
  map.focus(x, y);
  return true;
}

// Adds an overlay drawn by `draw(context, view)` on every sector, now and as the map moves. `view` has
// `sector` ({ x, y, size } in fields), `field` ([width, height] in pixels) and `toPixel(x, y)` (a field's
// top-left corner on this sector's canvas). `id` names the overlay: adding one with the same id replaces it.
// Returns { redraw(), remove() }.
export function addMapOverlay(window, { id, draw }) {
  const map = gameMap(window);
  const handler = map?.mapHandler;
  if (typeof handler?.spawnSector !== 'function' || typeof map.map?.pixelByCoord !== 'function') throw new Error('The game map was not found on this page.');
  const document = window.document;
  const className = `tw-overlay-${id}`;
  removeOverlay(window, id);
  const original = handler.spawnSector;
  const wrapped = function spawnSector(data, sector) {
    const result = original.call(this, data, sector);
    try {
      drawSector(sector);
    } catch {
      // A drawing error must not break the game's map.
    }
    return result;
  };
  wrapped.twOverlay = { id, original };
  handler.spawnSector = wrapped;

  function drawSector(sector) {
    const size = Number(map.map.sectorSize);
    const [width, height] = map.map.scale ?? map.tileSize;
    const canvas = document.createElement('canvas');
    canvas.className = className;
    canvas.width = width * size;
    canvas.height = height * size;
    canvas.style.position = 'absolute';
    canvas.style.zIndex = '10';
    canvas.style.pointerEvents = 'none';
    const context = canvas.getContext('2d');
    if (!context) return;
    const origin = map.map.pixelByCoord(sector.x, sector.y);
    const toPixel = (x, y) => {
      const pixel = map.map.pixelByCoord(x, y);
      return [pixel[0] - origin[0], pixel[1] - origin[1]];
    };
    draw(context, { sector: { x: sector.x, y: sector.y, size }, field: [width, height], toPixel });
    sector.appendElement(canvas, 0, 0);
  }

  const redraw = () => map.reload?.();
  redraw();
  return {
    redraw,
    remove() {
      removeOverlay(window, id);
      redraw();
    },
  };
}

// Takes the overlay's wrapper off spawnSector (wherever it sits among other wrappers) and its canvases away.
function removeOverlay(window, id) {
  const handler = gameMap(window).mapHandler;
  let holder = handler;
  let key = 'spawnSector';
  while (holder[key]?.twOverlay) {
    if (holder[key].twOverlay.id === id) {
      holder[key] = holder[key].twOverlay.original;
      break;
    }
    holder = holder[key].twOverlay;
    key = 'original';
  }
  for (const canvas of window.document.querySelectorAll(`canvas.tw-overlay-${id}`)) canvas.remove();
}
