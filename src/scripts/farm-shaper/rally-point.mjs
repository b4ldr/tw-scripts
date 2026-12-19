// Fills the rally point form. It only types values into the page; the player still clicks Attack.

function setValue(element, value) {
  element.value = String(value);
  element.dispatchEvent(new element.ownerDocument.defaultView.Event('input', { bubbles: true }));
  element.dispatchEvent(new element.ownerDocument.defaultView.Event('change', { bubbles: true }));
}

export function unitInput(document, unit) {
  return document.getElementById(`unit_input_${unit}`) ?? document.querySelector(`#command-data-form input[name="${unit}"]`);
}

export function availableUnits(document, unit) {
  const text = document.getElementById(`units_entry_all_${unit}`)?.textContent ?? '';
  const count = Number(text.replace(/[^\d]/g, ''));
  return text && Number.isInteger(count) ? count : null;
}

export function fillUnits(document, units) {
  const missing = [];
  const shortages = [];
  for (const input of document.querySelectorAll('input[id^="unit_input_"]')) {
    if (input.value !== '') setValue(input, '');
  }
  for (const [unit, count] of Object.entries(units)) {
    const input = unitInput(document, unit);
    if (!input) { missing.push(unit); continue; }
    setValue(input, count);
    const available = availableUnits(document, unit);
    if (available !== null && available < count) shortages.push({ unit, needed: count, available });
  }
  return { missing, shortages };
}

export function catapultTargetSelect(document) {
  return document.querySelector('select[name="building"]');
}

export function selectCatapultTarget(document, building) {
  const select = catapultTargetSelect(document);
  if (!select) throw new Error('No catapult target selector on this page.');
  if (![...select.options].some((option) => option.value === building)) throw new Error(`The catapult target "${building}" is not available here.`);
  setValue(select, building);
  return true;
}
