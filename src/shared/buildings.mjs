// Building metadata shared by scripts. `minLevel` matches the game's rules (headquarters, farm and
// warehouse cannot drop below level 1); get_building_info can override it per world.
export const BUILDINGS = {
  main: { name: 'Headquarters', minLevel: 1 },
  barracks: { name: 'Barracks', minLevel: 0 },
  stable: { name: 'Stable', minLevel: 0 },
  garage: { name: 'Workshop', minLevel: 0 },
  church: { name: 'Church', minLevel: 0 },
  church_f: { name: 'First church', minLevel: 0, catapultable: false },
  watchtower: { name: 'Watchtower', minLevel: 0 },
  snob: { name: 'Academy', minLevel: 0 },
  smith: { name: 'Smithy', minLevel: 0 },
  place: { name: 'Rally point', minLevel: 0 },
  statue: { name: 'Statue', minLevel: 0 },
  market: { name: 'Market', minLevel: 0 },
  wood: { name: 'Timber camp', minLevel: 0 },
  stone: { name: 'Clay pit', minLevel: 0 },
  iron: { name: 'Iron mine', minLevel: 0 },
  farm: { name: 'Farm', minLevel: 1 },
  storage: { name: 'Warehouse', minLevel: 1 },
  hide: { name: 'Hiding place', minLevel: 0, catapultable: false },
  wall: { name: 'Wall', minLevel: 0 },
};

export const RESOURCE_BUILDINGS = ['wood', 'stone', 'iron'];

export function buildingName(id) {
  return BUILDINGS[id]?.name ?? id;
}

export function minimumLevel(id, buildingInfo = {}) {
  const fromWorld = Number(buildingInfo?.[id]?.min_level);
  if (Number.isInteger(fromWorld) && fromWorld >= 0) return fromWorld;
  return BUILDINGS[id]?.minLevel ?? 0;
}

export function isCatapultTarget(id) {
  return id in BUILDINGS ? BUILDINGS[id].catapultable !== false : true;
}
