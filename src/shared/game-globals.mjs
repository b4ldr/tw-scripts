/* global RelicSystem, TWMap */
// Game objects declared with a top-level `let` or `const` are reachable by name in the page but are not
// properties of `window`: the game's RelicSystem.js starts with `let RelicSystem;` (en158, 2026-12), so
// window.RelicSystem is undefined. In the page itself (window === globalThis) these look the name up
// directly; with an injected window (tests, mocks) they use its property.
// RelicSelect, UI, Dialog and TribalWars are `var`s, so window.<name> works for them.

export function gameRelicSystem(window) {
  if (window.RelicSystem) return window.RelicSystem;
  return window === globalThis && typeof RelicSystem !== 'undefined' ? RelicSystem : undefined;
}

// How map.js declares TWMap is unverified, so it gets the same treatment.
export function gameMap(window) {
  if (window.TWMap) return window.TWMap;
  return window === globalThis && typeof TWMap !== 'undefined' ? TWMap : undefined;
}
