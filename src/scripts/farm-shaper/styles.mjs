export const DIALOG_ID = 'farm-shaper';

export const STYLES = `
  <style>
    #popup_box_FarmShaper { box-sizing: border-box; width: min(860px, calc(100vw - 24px)); max-width: calc(100vw - 24px); }
    #farm-shaper { box-sizing: border-box; width: min(860px, calc(100vw - 24px)); max-width: calc(100vw - 24px); max-height: calc(100vh - 24px); max-height: calc(100dvh - 24px); padding: 16px; overflow: auto; border: 1px solid #9d8b69; border-radius: 4px; background: #f4e4bc; color: #281e14; font: 14px/1.4 sans-serif; }
    #farm-shaper.farm-shaper-native-dialog { position: fixed; inset: 0; margin: auto; box-shadow: 0 8px 28px rgba(0, 0, 0, 0.3); }
    #farm-shaper.farm-shaper-game-dialog { max-height: min(80vh, 720px); }
    #farm-shaper::backdrop { background: rgba(0, 0, 0, 0.5); }
    #farm-shaper h2 { margin: 0 0 8px; font-size: 18px; }
    #farm-shaper h3 { margin: 16px 0 4px; font-size: 15px; }
    #farm-shaper p { margin: 8px 0; }
    #farm-shaper label { display: inline-block; margin: 4px 12px 4px 0; }
    #farm-shaper input[type=number] { width: 70px; }
    #farm-shaper table { width: 100%; border-collapse: collapse; margin-top: 8px; text-align: left; }
    #farm-shaper th, #farm-shaper td { padding: 4px 6px; border: 1px solid #c5b18a; }
    #farm-shaper th { background: #e6d3aa; }
    #farm-shaper tr.farm-shaper-done td { color: #7a6a50; text-decoration: line-through; }
    #farm-shaper tr.farm-shaper-next td { font-weight: bold; }
    #farm-shaper [data-close] { position: sticky; top: 0; z-index: 1; float: right; width: 32px; height: 32px; padding: 0; border: 1px solid #9d8b69; border-radius: 2px; background: #f4e4bc; color: #281e14; font-size: 22px; line-height: 1; cursor: pointer; }
    #farm-shaper [hidden] { display: none; }
    #farm-shaper .farm-shaper-warning { color: #8d2418; font-weight: bold; }
    #farm-shaper .farm-shaper-actions { margin-top: 12px; display: flex; flex-wrap: wrap; gap: 8px; }
  </style>
`;

const UNIT_LABELS = { spear: 'Spear', sword: 'Sword', axe: 'Axe', archer: 'Archer', spy: 'Scout', light: 'LC', marcher: 'MA', heavy: 'HC', ram: 'Ram', catapult: 'Cat', knight: 'Paladin', snob: 'Noble' };

export function formatUnits(units) {
  return Object.entries(units).filter(([, count]) => count > 0).map(([unit, count]) => `${count} ${UNIT_LABELS[unit] ?? unit}`).join(', ');
}
