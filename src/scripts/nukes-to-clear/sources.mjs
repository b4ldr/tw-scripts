// Where the defence comes from: your own village's overview, or a report on an enemy village.
import { getGameData } from '../../shared/game-data.mjs';
import { readVillageBuffs, readVillageUnits, VILLAGE_OVERVIEW_SCREEN } from '../../shared/village-overview.mjs';
import { parseReport } from '../../shared/report.mjs';

function wallLevel(value) {
  const level = Number(value);
  return Number.isInteger(level) && level >= 0 && level <= 20 ? level : null;
}

export function readOverviewSource(window) {
  const units = readVillageUnits(window.document, 'all');
  if (!units) throw new Error('The Units widget is not on this page. Show it on the village overview and run the script again.');
  const village = getGameData(window).village ?? {};
  return {
    kind: 'own',
    title: `Your village: ${village.name ?? ''}`.trim(),
    note: 'Troops in the village (own and support).',
    units,
    wall: wallLevel(village.buildings?.wall),
    // Your morale against an attacker depends on them, so it starts at 100%.
    morale: 100,
    buffs: readVillageBuffs(window.document),
  };
}

export function readReportSource(document) {
  const report = parseReport(document);
  const quantity = report.defenderUnits;
  if (!quantity || Object.keys(quantity).length === 0) throw new Error("The report doesn't show the defending troops.");
  const losses = report.defenderLosses ?? {};
  const units = Object.fromEntries(Object.entries(quantity).map(([unit, count]) => [unit, Math.max(0, count - (losses[unit] ?? 0))]));
  const target = report.defender;
  return {
    kind: 'enemy',
    title: `Enemy: ${target?.name ?? 'village'}${target?.coord ? ` (${target.coord})` : ''}`,
    note: 'Troops in the village when the report was made, after its losses.',
    units,
    // After a ram attack, the wall the rams left; otherwise the scouted wall.
    wall: wallLevel(report.ramDamage?.to ?? report.buildings?.wall),
    morale: report.morale ?? 100,
    // The report shows unit buffs but not wall effectiveness or the flag (unverified).
    buffs: report.defenderBuffs,
  };
}

// Returns null when the page is neither: the caller then opens the village overview.
export function readSource(window) {
  const data = getGameData(window);
  if (data.screen === VILLAGE_OVERVIEW_SCREEN) return readOverviewSource(window);
  if (data.screen === 'report') {
    if (!new URLSearchParams(window.location.search).get('view')) throw new Error('Open a report first.');
    return readReportSource(window.document);
  }
  return null;
}
