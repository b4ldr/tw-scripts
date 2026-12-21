import test from 'node:test';
import assert from 'node:assert/strict';
import { Window } from 'happy-dom';
import { rowCheckbox, tickRows } from '../../src/shared/row-checkboxes.mjs';

function table() {
  const window = new Window();
  window.document.body.innerHTML = `<table>
    <tr><th>Village</th></tr>
    <tr data-id="a"><td><input type="checkbox"></td></tr>
    <tr data-id="b"><td><input type="checkbox" checked></td></tr>
    <tr data-id="c"><td><input type="checkbox"></td></tr>
    <tr data-id="total"><td>Total</td></tr>
  </table>`;
  return { window, rows: [...window.document.querySelectorAll('tr')] };
}

test('finds the checkbox in a row, or null', () => {
  const { rows } = table();
  assert.equal(rowCheckbox(rows[0]), null);
  assert.equal(rowCheckbox(rows[1]).type, 'checkbox');
  assert.equal(rowCheckbox(null), null);
});

test('ticks exactly the accepted rows and reports changes', () => {
  const { rows } = table();
  const changed = [];
  for (const row of rows) rowCheckbox(row)?.addEventListener('change', () => changed.push(row.dataset.id));
  const ticked = tickRows(rows, (row) => row.dataset.id === 'a' || row.dataset.id === 'total');
  assert.equal(ticked, 1, 'rows without a checkbox are skipped');
  assert.deepEqual(rows.map((row) => rowCheckbox(row)?.checked ?? null), [null, true, false, false, null]);
  assert.deepEqual(changed, ['a', 'b'], 'only boxes that changed fire change');
  assert.equal(tickRows(rows, () => false), 0);
});
