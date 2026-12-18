import test from 'node:test';
import assert from 'node:assert/strict';
import { extractVillages } from '../../../src/scripts/village-renamer/villages.mjs';

function village(id, name, text = `${name} (430|414) K44`) {
  const label = {
    getAttribute: (attribute) => attribute === 'data-text' ? name : null,
    textContent: text,
  };
  return {
    getAttribute: (attribute) => attribute === 'data-id' ? id : null,
    querySelector: (selector) => selector === '.quickedit-label' ? label : null,
  };
}

function page(elements) {
  return { querySelectorAll: (selector) => selector === '.quickedit-vn' ? elements : [] };
}

test('extracts names and coordinates in page order', () => {
  const result = extractVillages(page([village('12121', 'Old Village Name'), village('4', 'Other Village', 'Other Village (123|456) K41')]));
  assert.deepEqual(result, [
    { id: '12121', name: 'Old Village Name', coordinates: '430|414' },
    { id: '4', name: 'Other Village', coordinates: '123|456' },
  ]);
});

test('uses the data attribute even when the displayed name has a coordinate-like value', () => {
  assert.equal(extractVillages(page([village('1', 'Home (111|222)')]))[0].name, 'Home (111|222)');
});

test('rejects empty pages, malformed entries and duplicate IDs', () => {
  assert.throws(() => extractVillages(page([])), /No villages found/);
  assert.throws(() => extractVillages(page([village('bad', 'Name')])), /valid ID or name/);
  assert.throws(() => extractVillages(page([village('1', '')])), /valid ID or name/);
  assert.throws(() => extractVillages(page([village('1', 'First'), village('1', 'Second')])), /Duplicate village ID/);
});