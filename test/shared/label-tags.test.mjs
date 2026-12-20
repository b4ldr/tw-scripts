import test from 'node:test';
import assert from 'node:assert/strict';
import { addTag, hasTag, labelTags, removeTag, stripTags } from '../../src/shared/label-tags.mjs';

test('reads only the tags at the start of a label', () => {
  assert.deepEqual(labelTags('[SNIPE] [dodge]  Ram, Village 1'), ['SNIPE', 'dodge']);
  assert.deepEqual(labelTags('Ram [SNIPE]'), []);
  assert.deepEqual(labelTags('[] Ram'), []);
  assert.deepEqual(labelTags(null), []);
  assert.equal(hasTag('[snipe] Ram', 'SNIPE'), true);
  assert.equal(hasTag('Ram [SNIPE]', 'SNIPE'), false);
  assert.equal(hasTag('[SNIPE] Ram', ''), false);
  assert.equal(stripTags(' [A] [B] Ram | sent '), 'Ram | sent');
});

test('adds a tag once and removes one tag, keeping the others', () => {
  assert.equal(addTag(' Ram, Village 1 ', 'SNIPE'), '[SNIPE] Ram, Village 1');
  assert.equal(addTag('[SNIPE] Ram', 'dodge'), '[dodge] [SNIPE] Ram');
  assert.equal(addTag('[snipe] Ram', 'SNIPE'), '[snipe] Ram');
  assert.equal(addTag('Ram', ' '), 'Ram');
  assert.equal(removeTag('[SUPPORT] [DODGE] Ram', 'support'), '[DODGE] Ram');
  assert.equal(removeTag('[DODGE] Ram', 'SNIPE'), '[DODGE] Ram');
  assert.equal(removeTag('[DODGE]', 'DODGE'), '');
});
