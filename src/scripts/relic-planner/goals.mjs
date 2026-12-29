// Each goal is a priority list of items. An item is a unit (or building or resource), and its stats are
// the relic stats that help it, written as the relics page's stat list writes them ("x" for the number).
// Items are matched to the world's stat list by these labels, because stat ids differ between worlds.
// English labels only (unverified in other languages).
export const RELIC_GOALS = [
  {
    id: 'attack',
    label: 'Attack',
    items: [
      { id: 'axe', label: 'Axe', stats: ['Axeman: +x% offense and defense power', 'Axeman: +x% attack power'] },
      { id: 'light', label: 'Light cavalry', stats: ['Light cavalry: +x% offense and defense power', 'Light cavalry: +x% attack power'] },
      { id: 'marcher', label: 'Mounted archer', unit: 'marcher', stats: ['Mounted archer: +x% offense and defense power', 'Mounted archer: +x% attack power'] },
      { id: 'ram', label: 'Ram', stats: ['Ram: +x% damage against buildings', 'Ram: +x% attack power'] },
      { id: 'catapult', label: 'Catapult', stats: ['Catapult: +x% damage against buildings', 'Catapult: +x% attack power'] },
    ],
  },
  {
    id: 'defence',
    label: 'Defence',
    items: [
      { id: 'heavy', label: 'Heavy cavalry', stats: ['Heavy cavalry: +x% offense and defense power', 'Heavy cavalry: +x% defense power'] },
      { id: 'sword', label: 'Swordsman', stats: ['Swordsman: +x% offense and defense power', 'Swordsman: +x% defense power'] },
      { id: 'spear', label: 'Spear fighter', stats: ['Spear fighter: +x% offense and defense power', 'Spear fighter: +x% defense power'] },
      { id: 'catapult', label: 'Catapult', stats: ['Catapult: +x% defense power'] },
      { id: 'archer', label: 'Archer', unit: 'archer', stats: ['Archer: +x% offense and defense power', 'Archer: +x% defense power'] },
    ],
  },
  {
    id: 'troops',
    label: 'Troops',
    items: [
      { id: 'barracks', label: 'Barracks', stats: ['+x% Barracks Recruit Speed', '-x% Barracks Recruit Costs'] },
      { id: 'stable', label: 'Stable', stats: ['+x% Stable Recruit Speed', '-x% Stable Recruit Costs'] },
      { id: 'workshop', label: 'Workshop', stats: ['+x% Workshop Recruit Speed', '-x% Workshop Recruit Costs'] },
    ],
  },
  {
    id: 'resources',
    label: 'Resources',
    items: [
      { id: 'wood', label: 'Wood', stats: ['+x% wood production'] },
      { id: 'clay', label: 'Clay', stats: ['+x% clay production'] },
      { id: 'iron', label: 'Iron', stats: ['+x% iron production'] },
    ],
  },
  {
    id: 'noble',
    label: 'Noble',
    items: [{ id: 'noble', label: 'Noble', stats: ['+x% Academy Recruit Speed', '-x% recruit costs for noblemen'] }],
  },
];

export function findGoal(goalId) {
  return RELIC_GOALS.find((goal) => goal.id === goalId) ?? RELIC_GOALS[0];
}

// The goal's items for this world, in the saved order, with their stat ids.
// `units` is game_data.units: archer items appear only on archer worlds.
// `saved` is { order: [itemId…], off: [itemId…], weights: { itemId: n } }.
// Default weights count down from the number of items (4, 3, 2, 1 for four items).
export function resolveGoal(goalId, { catalogue, units = [], saved = {} }) {
  const goal = findGoal(goalId);
  const byLabel = new Map([...catalogue].map(([id, label]) => [label, id]));
  const available = goal.items.filter((item) => !item.unit || units.includes(item.unit));
  const order = Array.isArray(saved.order) ? saved.order : [];
  const rank = (item) => {
    const index = order.indexOf(item.id);
    return index < 0 ? order.length + available.indexOf(item) : index;
  };
  const sorted = [...available].sort((a, b) => rank(a) - rank(b));
  const off = new Set(Array.isArray(saved.off) ? saved.off : []);
  const warnings = [];
  const items = sorted.map((item, index) => {
    const statIds = item.stats.map((label) => byLabel.get(label)).filter(Boolean);
    if (statIds.length === 0) warnings.push(`${item.label}: no matching stat in this world's relic stat list.`);
    const weight = Number(saved.weights?.[item.id]);
    return {
      id: item.id,
      label: item.label,
      statIds,
      enabled: !off.has(item.id),
      weight: Number.isFinite(weight) && weight >= 0 ? weight : sorted.length - index,
    };
  });
  return { goal, items, warnings };
}
