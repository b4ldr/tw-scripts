import test from 'node:test';
import assert from 'node:assert/strict';
import { Window } from 'happy-dom';
import { planFigures, renderComparison } from '../../../src/scripts/relic-planner/compare.mjs';
import { planRelics } from '../../../src/scripts/relic-planner/placement.mjs';
import { AXE, CATALOGUE, relic, village } from './helpers.mjs';

// Two relics: one equipped at village 1, one free; five villages in a row, 3 fields apart.
const villages = [1, 2, 3, 4, 5].map((id) => village(id, 500 + (id - 1) * 3, 500));
const relics = [relic(1, 'Axeman: +20% offense and defense power', { villageId: 1 }), relic(2, 'Axeman: +10% attack power')];
const plan = (strategy) => planRelics({ relics, catalogue: CATALOGUE, villages, targets: villages, items: [AXE], strategy, scoring: 'balanced', keepEquipped: true });

test('counts villages buffed, villages at the cap, % per item and moves, now and with the plan', async () => {
  const result = await plan('total');
  assert.deepEqual(planFigures(result, 'before'), { covered: 1, capped: 1, coverage: [20], moves: 0 });
  const after = planFigures(result);
  assert.equal(after.covered, 2);
  assert.deepEqual(after.coverage, [30]);
  assert.equal(after.moves, 1);
});

test('the Debug table shows now and every strategy, the chosen one in bold, hidden until Debug is ticked', async () => {
  const plans = await Promise.all(['total', 'coverage', 'greedy'].map(async (strategy) => ({ strategy, plan: await plan(strategy) })));
  const window = new Window();
  window.document.body.innerHTML = renderComparison(plans, 'coverage');
  const table = window.document.querySelector('[data-compare]');
  assert.ok(table.classList.contains('rp-detail'));
  const rows = [...table.querySelectorAll('tr')].slice(1).map((row) => [...row.children].map((cell) => cell.textContent.trim()));
  assert.deepEqual(rows.map((row) => row[0]), ['Now', 'Max total benefit', 'Max coverage', 'Greedy (fill one village first)']);
  assert.equal(table.querySelector('tr.rp-chosen strong').textContent, 'Max coverage');
  assert.deepEqual(rows[0], ['Now', '1', '1', '20%', '0']);
});
