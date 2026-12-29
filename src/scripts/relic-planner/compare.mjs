import { escapeHtml } from '../../shared/tribal-wars-ui.mjs';
import { RELIC_STAT_CAP } from '../../shared/relics.mjs';
import { STRATEGIES } from './placement.mjs';

const round = (value) => Math.round(value);

// The figures that tell the strategies apart, from one plan: target villages with a buff for the goal,
// villages at the cap on at least one goal stat, the % added per item over the target villages, and the
// relics that change place. `when` is 'after' (the plan) or 'before' (today's placement).
export function planFigures(plan, when = 'after') {
  const key = when === 'after' ? 'value' : 'before';
  return {
    covered: plan.summary[when].covered,
    capped: plan.villages.filter((row) => row.stats.some((stat) => stat.goal && stat[key] >= RELIC_STAT_CAP)).length,
    coverage: plan.summary[when].coverage.map(round),
    moves: when === 'after' ? plan.rows.filter((row) => row.action !== 'keep').length + plan.removed.length : 0,
  };
}

// The Debug table: today's placement and each strategy with the same settings, the chosen one marked.
// `plans` is [{ strategy, plan }].
export function renderComparison(plans, chosen) {
  const { items } = plans[0].plan;
  const label = (id) => STRATEGIES.find((strategy) => strategy.id === id)?.label ?? id;
  const row = (name, figures, mark = false) => `<tr${mark ? ' class="rp-chosen"' : ''}>
      <td>${mark ? `<strong>${escapeHtml(name)}</strong>` : escapeHtml(name)}</td>
      <td>${figures.covered}</td><td>${figures.capped}</td>
      ${figures.coverage.map((value) => `<td>${value}%</td>`).join('')}
      <td>${figures.moves}</td>
    </tr>`;
  return `<details class="rp-detail" data-compare open><summary>Debug: strategies compared (same goal, villages, scoring and Keep equipped relics)</summary>
    <table class="vis rp-compare"><tr><th>Placement</th><th>Villages with a goal buff</th><th>Villages at 20%</th>${items.map((item) => `<th>${escapeHtml(item.label)}</th>`).join('')}<th>Changes (equip, move, remove)</th></tr>
    ${row('Now', planFigures(plans[0].plan, 'before'))}
    ${plans.map(({ strategy, plan }) => row(label(strategy), planFigures(plan), strategy === chosen)).join('')}
    </table>
    <p class="rp-note">Item columns: % added up over the target villages, each stat capped at 20% per village. Villages at 20%: at the cap on at least one stat for this goal.</p>
  </details>`;
}
