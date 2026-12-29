// Small synthetic relics and villages for planner tests.
export const CATALOGUE = new Map([
  ['1', 'Spear fighter: +x% offense and defense power'],
  ['3', 'Axeman: +x% offense and defense power'],
  ['5', 'Light cavalry: +x% offense and defense power'],
  ['7', 'Heavy cavalry: +x% offense and defense power'],
  ['8', 'Catapult: +x% damage against buildings'],
  ['9', 'Ram: +x% damage against buildings'],
  ['15', '+x% wood production'],
  ['24', 'Axeman: +x% attack power'],
  ['26', 'Light cavalry: +x% attack power'],
  ['29', 'Catapult: +x% attack power'],
  ['30', 'Ram: +x% attack power'],
  ['43', '+x% Academy Recruit Speed'],
  ['44', '-x% recruit costs for noblemen'],
]);

// main: a stat name such as 'Axeman: +10% offense and defense power'. subs: [[id, name], …].
export function relic(id, main, { subs = [], range = 2, villageId = null, cooldown = null, lockedState = null, inactiveUntil = null, equippedAt = villageId ? '2026-12-01 10:00:00' : null, tradeOfferId = null } = {}) {
  return {
    id: String(id),
    name: `Relic ${id}`,
    type: 'test',
    quality: range === 2 ? 'polished' : 'superior',
    qualityName: range === 2 ? 'Sturdy' : 'Superior',
    qualityRank: 1,
    range,
    villageId: villageId === null ? null : String(villageId),
    equippedAt,
    cooldown,
    inactiveUntil,
    lockedState,
    tradeOfferId,
    mainStat: { name: main, effectType: 'test' },
    subStats: subs.map(([statId, name]) => ({ id: String(statId), name, perfect: false })),
  };
}

export const village = (id, x, y) => ({ id: String(id), name: `Village ${id}`, x, y, coord: `${x}|${y}` });

export function item(id, label, statIds, extra = {}) {
  return { id, label, statIds, enabled: true, weight: 1, ...extra };
}

export const AXE = item('axe', 'Axe', ['3', '24']);
export const LIGHT = item('light', 'Light cavalry', ['5', '26']);
