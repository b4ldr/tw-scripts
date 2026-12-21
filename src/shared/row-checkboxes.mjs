// The selection checkbox in a game table row, such as the boxes the game's Send back and Withdraw
// buttons act on. Returns null for rows without one (headers, totals).
export function rowCheckbox(row) {
  return row?.querySelector('input[type=checkbox]') ?? null;
}

// Ticks the checkbox of every row `shouldTick(row)` accepts and unticks the others, so the selection
// is exactly those rows. Each changed box gets a bubbling change event in case the game listens for
// it (unverified in game). Nothing is submitted. Returns how many boxes are ticked.
export function tickRows(rows, shouldTick) {
  let ticked = 0;
  for (const row of rows) {
    const box = rowCheckbox(row);
    if (!box) continue;
    const checked = Boolean(shouldTick(row));
    if (box.checked !== checked) {
      box.checked = checked;
      box.dispatchEvent(new box.ownerDocument.defaultView.Event('change', { bubbles: true }));
    }
    if (checked) ticked += 1;
  }
  return ticked;
}
