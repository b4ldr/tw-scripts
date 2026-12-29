// Short unit labels for script UIs, and a one-line summary of a set of units.
export const UNIT_LABELS = { spear: 'Spear', sword: 'Sword', axe: 'Axe', archer: 'Archer', spy: 'Scout', light: 'LC', marcher: 'MA', heavy: 'HC', ram: 'Ram', catapult: 'Cat', knight: 'Paladin', snob: 'Noble', militia: 'Militia' };

export function unitLabel(unit) {
  return UNIT_LABELS[unit] ?? unit;
}

// For example "6000 Axe, 3000 LC, 300 Ram". Units with no count are left out.
export function formatUnits(units) {
  return Object.entries(units).filter(([, count]) => count > 0).map(([unit, count]) => `${count} ${unitLabel(unit)}`).join(', ');
}
