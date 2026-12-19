// Reads the global `game_data` object the game exposes on every game.php page.
export function getGameData(window) {
  const data = window?.game_data;
  if (!data || typeof data !== 'object') throw new Error('Tribal Wars game data is unavailable. Run this script inside the game.');
  return data;
}

export function getCurrentVillage(window) {
  const village = getGameData(window).village;
  const id = String(village?.id ?? '');
  if (!/^\d+$/.test(id)) throw new Error('The current village is unavailable.');
  return { id, name: village.name ?? '', x: Number(village.x), y: Number(village.y), coord: village.coord ?? `${village.x}|${village.y}` };
}

export function getWorld(window) {
  const world = getGameData(window).world;
  return typeof world === 'string' && world ? world : window.location.host;
}
