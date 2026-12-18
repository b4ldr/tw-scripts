import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequestThrottle } from '../../../src/scripts/village-renamer/request-throttle.mjs';

test('enforces a minimum interval between request starts', async () => {
  let time = 0;
  const waits = [];
  const waitForSlot = createRequestThrottle({
    intervalMs: 200,
    now: () => time,
    wait: async (delay) => { waits.push(delay); time += delay; },
  });
  await waitForSlot();
  assert.deepEqual(waits, []);
  time += 75;
  await waitForSlot();
  assert.deepEqual(waits, [125]);
  assert.equal(time, 200);
});

test('does not add a delay when the previous request already took longer than the interval', async () => {
  let time = 0;
  let waits = 0;
  const waitForSlot = createRequestThrottle({
    intervalMs: 200,
    now: () => time,
    wait: async () => { waits += 1; },
  });
  await waitForSlot();
  time += 350;
  await waitForSlot();
  assert.equal(waits, 0);
});

test('rejects invalid throttle dependencies', () => {
  assert.throws(() => createRequestThrottle({ intervalMs: -1, wait: async () => {}, now: () => 0 }), /non-negative/);
  assert.throws(() => createRequestThrottle({ intervalMs: 200, wait: null, now: () => 0 }), /requires wait and clock/);
});
