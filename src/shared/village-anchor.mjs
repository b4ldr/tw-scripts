import { parseLastCoordinates } from './coordinates.mjs';

// Reads a game village link: <span class="village_anchor" data-player="…" data-id="…"><a>Name (Player) (x|y) K44</a></span>.
// The label is the link text as shown; it can include the owner's name, so it is not split further.
// Returns null when the element has no coordinates.
export function parseVillageAnchor(element) {
  const anchor = element?.matches?.('.village_anchor') ? element : element?.querySelector?.('.village_anchor');
  if (!anchor) return null;
  const label = anchor.textContent.replace(/\s+/g, ' ').trim();
  const coordinates = parseLastCoordinates(label);
  if (!coordinates) return null;
  return {
    id: anchor.getAttribute('data-id') ?? '',
    playerId: anchor.getAttribute('data-player') ?? '',
    label,
    ...coordinates,
  };
}
