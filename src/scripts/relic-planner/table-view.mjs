import { getGameScreenUrl } from '../../shared/game-page.mjs';
import { relicActionHash } from '../../shared/relic-actions.mjs';
import { RELICS_MODE, RELICS_SCREEN } from '../../shared/relics.mjs';
import { escapeHtml } from '../../shared/tribal-wars-ui.mjs';

const percent = (value) => `${Math.round(value * 10) / 10}%`;

export function villageLabel(village) {
  if (!village) return '?';
  if (village.x === undefined) return `village ${village.id}`;
  return `${village.name} (${village.x}|${village.y})`;
}

export function villageLink(location, village) {
  if (!village?.id) return escapeHtml(villageLabel(village));
  return `<a href="${escapeHtml(getGameScreenUrl(location, 'info_village', { id: village.id }))}">${escapeHtml(villageLabel(village))}</a>`;
}

function coordinateLink(location, village) {
  return `<a href="${escapeHtml(getGameScreenUrl(location, 'info_village', { id: village.id }))}">${escapeHtml(`${village.x}|${village.y}`)}</a>`;
}

// "Axeman: +12% attack power" → the unit in bold, the buff plain. Stats with no unit stay plain.
function statHtml(text) {
  const match = String(text).match(/^([^:]+):\s*(.*)$/);
  return match ? `<strong>${escapeHtml(match[1])}</strong>: ${escapeHtml(match[2])}` : escapeHtml(text);
}

function relicCell(relic, buffs) {
  return `<strong class="relic-quality-${escapeHtml(relic.quality)}">${escapeHtml(relic.name)}</strong><br><small>${buffs.map((buff) => statHtml(buff.name)).join('<br>')}</small>`;
}

// The relics Inventory tab with `village` selected, in a new tab. The hash names the change, so clicking
// the quickbar link there opens the game's own Equip or Remove confirmation for it (apply-change.mjs).
export function relicsPageLink(location, village, text, title, action) {
  const url = getGameScreenUrl(location, RELICS_SCREEN, { village: village.id, mode: RELICS_MODE }) + relicActionHash({ ...action, villageId: village.id });
  return `<a href="${escapeHtml(url)}" target="_blank" rel="noopener" title="${escapeHtml(title)}" data-open-relics>${escapeHtml(text)}</a>`;
}

function linkCell(location, row) {
  if (row.action === 'keep' || !row.host?.id) return '';
  return relicsPageLink(location, row.host, 'Open ↗', `Open the relics page in ${villageLabel(row.host)}, then click the quickbar link there to equip ${row.relic.name}`, { type: 'equip', relicId: row.relic.id });
}

export function actionCell(location, row) {
  const replaces = row.replaces ? ` (replaces ${escapeHtml(row.replaces.name)})` : '';
  if (row.action === 'keep') return 'Keep';
  if (row.action === 'move') return `Move from ${villageLink(location, row.from)}${replaces}`;
  return `Equip${replaces}`;
}

const villageCount = (count) => `${count} village${count === 1 ? '' : 's'}`;

// The 20% cap is per village and per stat: a village already at 15% gains only 5% from a 10% relic.
// Plain: the relic's buff, "Axeman: +10% attack power".
// Debug: also the target villages it raises, "…: 3 villages", and where the cap cuts it short,
// "…: +10% in 1 village, +5% in 2 villages (capped at 20% per village)", "(2 villages already at 20%: nothing added there)".
function capDetail(stat, label) {
  if (!stat.reach.length) return `<s>${label}</s> <small>(adds nothing: every village in range is already at 20%)</small>`;
  const atCap = stat.capped > 0 ? ` <small>(${villageCount(stat.capped)} already at 20%: nothing added there)</small>` : '';
  if (stat.reach.length === 1 && stat.reach[0].added === stat.value) return `${label}: ${villageCount(stat.reach[0].villages)}${atCap}`;
  return `${label}: ${stat.reach.map(({ added, villages }) => `+${percent(added)} in ${villageCount(villages)}`).join(', ')} <small>(capped at 20% per village)</small>${atCap}`;
}

function addsCell(adds) {
  return adds.map((stat) => {
    const label = statHtml(statText(stat, stat.value));
    return `<span class="rp-simple">${label}</span><span class="rp-detail">${capDetail(stat, label)}</span>`;
  }).join('<br>');
}

const VILLAGE_ACTIONS = { keep: 'keep', move: 'move here', equip: 'equip', fixed: 'stays put' };

// "Axeman: +x% attack power" with 12 → "Axeman: +12% attack power".
function statText(stat, value) {
  return /x%/.test(stat.label) ? stat.label.replace(/x%/, percent(value)) : `${stat.label} ${percent(value)}`;
}

function villageRelicCell(row) {
  const removed = row.removed ? `<br><small>remove ${escapeHtml(row.removed.name)}</small>` : '';
  if (!row.relic) return `None${removed}`;
  return `<span class="relic-quality-${escapeHtml(row.relic.quality)}">${escapeHtml(row.relic.name)}</span><br><small>${escapeHtml(VILLAGE_ACTIONS[row.action] ?? row.action)}</small>${removed}`;
}

function bonusCell(stats) {
  if (!stats.length) return 'None';
  return stats.map((stat) => {
    const text = stat.value > 0 ? statHtml(statText(stat, stat.value)) : `<s>${statHtml(statText(stat, stat.before))}</s>`;
    const was = stat.value > 0 && stat.before !== stat.value ? ` <small>(was ${percent(stat.before)})</small>` : '';
    return `${text}${was}`;
  }).join('<br>');
}

function villageRowsHtml(location, villages) {
  return villages.map((row) => `<tr data-village="${escapeHtml(row.village.id)}">
      <td>${coordinateLink(location, row.village)}<br><small>${escapeHtml(row.village.name ?? '')}</small></td>
      <td>${villageRelicCell(row)}</td>
      <td>${bonusCell(row.stats)}</td>
    </tr>`).join('');
}

const STATE_LABELS = { inactive: 'inactive after a conquest', cooldown: 'can\'t be removed yet', locked: 'locked: loyalty below 100', equipped: 'kept (Keep equipped relics)' };

// The plan as HTML: warnings, a summary, one row per relic to keep, move or equip, the relics to remove,
// one row per target village with its relic and buffs, then the relics that stay put or have no stat for the goal.
export function renderPlan(plan, { location, extraWarnings = [] }) {
  const warnings = [...extraWarnings, ...plan.warnings];
  const { summary } = plan;
  const unbuffed = summary.targets - plan.villages.filter((row) => row.stats.some((stat) => stat.value > 0)).length;
  const rows = plan.rows.map((row, index) => `<tr data-relic="${escapeHtml(row.relic.id)}" data-action="${row.action}">
      <td>${index + 1}</td>
      <td>${relicCell(row.relic, row.buffs)}</td>
      <td>${villageLink(location, row.host)}</td>
      <td>${actionCell(location, row)}</td>
      <td>${linkCell(location, row)}</td>
      <td>${row.covered}</td>
      <td>${addsCell(row.adds)}</td>
    </tr>`).join('');
  const fixed = plan.fixed.map(({ relic, state, captured, host }) => `<li>${escapeHtml(relic.name)} in ${villageLink(location, host)}: ${escapeHtml(state === 'inactive' && captured ? 'captured, inactive for 24h' : STATE_LABELS[state] ?? state)}</li>`).join('');
  const removed = plan.removed.map(({ relic, host }) => `<li>${escapeHtml(relic.name)} from ${villageLink(location, host)}${host?.id ? ` ${relicsPageLink(location, host, 'Open ↗', `Open the relics page in ${villageLabel(host)}, then click the quickbar link there to remove ${relic.name}`, { type: 'remove', relicId: relic.id })}` : ''}</li>`).join('');
  return `
    ${warnings.length ? `<ul class="rp-warnings" data-warnings>${warnings.map((warning) => `<li>${escapeHtml(warning)}</li>`).join('')}</ul>` : ''}
    <p data-summary>Target villages: <strong>${summary.targets}</strong>. With a buff for this goal: <strong>${summary.before.covered}</strong> now, <strong>${summary.after.covered}</strong> with this plan. Relic slots: ${plan.slots.fixed} staying put, ${plan.slots.planned} planned, ${plan.slots.max} in all.</p>
    ${removed ? `<h4>Remove first</h4><p>These relics leave the plan: remove them to free their slot.</p><ul data-removed>${removed}</ul>` : ''}
    ${plan.rows.length ? `<h4>Changes</h4><table class="vis rp-plan" data-plan-table><tr><th>#</th><th>Relic</th><th>Village</th><th>Action</th><th>Make the change</th><th>Targets covered</th><th>Adds</th></tr>${rows}</table>` : '<p data-empty>No relic placement improves this goal.</p>'}
    ${plan.villages.length ? `<h4>Villages</h4><table class="vis rp-villages" data-village-table><tr><th>Village</th><th>Relic</th><th>Bonuses with this plan</th></tr>${villageRowsHtml(location, plan.villages)}</table>
    <p class="rp-note">Each stat is capped at 20% per village. Stats for this goal come first.${unbuffed > 0 ? ` ${unbuffed} of the ${summary.targets} target villages get no buff with this plan.` : ''}</p>` : ''}
    ${fixed ? `<details data-fixed><summary>Staying put: ${plan.fixed.length}</summary><ul>${fixed}</ul></details>` : ''}
    ${plan.noGoal.length ? `<p data-no-goal>${plan.noGoal.length} relics in your inventory have no stat for this goal.</p>` : ''}
    ${plan.trade.length ? `<p>${plan.trade.length} relics are offered in a trade and are left out.</p>` : ''}`;
}
