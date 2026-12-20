import test from 'node:test';
import assert from 'node:assert/strict';
import { MAX_BAND_LIMITS, bandColor, gradientColor, relativePosition, bandLabel, distanceBand, formatBandLimits, isValidBandLimits, parseBandLimits } from '../../src/shared/distance-bands.mjs';

test('parses band limits from commas, spaces or semicolons', () => {
  assert.deepEqual(parseBandLimits('10, 20,40 ; 70.5'), [10, 20, 40, 70.5]);
  assert.equal(formatBandLimits([10, 20, 40]), '10, 20, 40');
});

test('rejects empty, non-positive, unsorted or too many limits', () => {
  assert.throws(() => parseBandLimits(''), /at least one/);
  assert.throws(() => parseBandLimits('10, x'), /numbers above 0/);
  assert.throws(() => parseBandLimits('0, 10'), /numbers above 0/);
  assert.throws(() => parseBandLimits('20, 10'), /go up/);
  assert.throws(() => parseBandLimits('10, 10'), /go up/);
  assert.throws(() => parseBandLimits(Array.from({ length: MAX_BAND_LIMITS + 1 }, (_, index) => index + 1).join(',')), /at most/);
  assert.equal(isValidBandLimits([10, 20]), true);
  assert.equal(isValidBandLimits([20, 10]), false);
  assert.equal(isValidBandLimits([]), false);
  assert.equal(isValidBandLimits('10,20'), false);
  assert.equal(isValidBandLimits(null), false);
});

test('puts a distance in the first band whose limit it does not exceed', () => {
  const limits = [10, 20];
  assert.equal(distanceBand(0, limits), 0);
  assert.equal(distanceBand(10, limits), 0);
  assert.equal(distanceBand(10.01, limits), 1);
  assert.equal(distanceBand(20, limits), 1);
  assert.equal(distanceBand(150, limits), 2);
});

test('colours go from green to red and labels describe each band', () => {
  assert.equal(bandColor(0, 3), 'hsl(120, 65%, 78%)');
  assert.equal(bandColor(1, 3), 'hsl(60, 65%, 78%)');
  assert.equal(bandColor(2, 3), 'hsl(0, 65%, 78%)');
  assert.equal(bandColor(0, 1), 'hsl(120, 65%, 78%)');
  assert.equal(gradientColor(0.25), 'hsl(90, 65%, 78%)');
  assert.equal(gradientColor(-1), 'hsl(120, 65%, 78%)');
  assert.equal(gradientColor(2), 'hsl(0, 65%, 78%)');
  assert.equal(bandLabel(0, [10, 20], 'fields'), 'Up to 10 fields');
  assert.equal(bandLabel(1, [10, 20], 'fields'), '10–20 fields');
  assert.equal(bandLabel(2, [10, 20], 'fields'), 'Over 20 fields');
  assert.equal(bandLabel(0, []), 'Any');
});

test('relative position runs from 0 at the closest to 1 at the furthest', () => {
  assert.equal(relativePosition(10, 10, 30), 0);
  assert.equal(relativePosition(20, 10, 30), 0.5);
  assert.equal(relativePosition(30, 10, 30), 1);
  assert.equal(relativePosition(5, 5, 5), 0);
});
