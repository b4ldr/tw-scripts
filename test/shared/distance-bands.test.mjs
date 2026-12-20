import test from 'node:test';
import assert from 'node:assert/strict';
import { MAX_BAND_LIMITS, bandColor, deriveBandLimits, isValidMaxDistance, parseMaxDistance, gradientColor, relativePosition, bandLabel, distanceBand, formatBandLimits, isValidBandLimits, parseBandLimits } from '../../src/shared/distance-bands.mjs';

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

test('derives equal bands from one maximum distance', () => {
  assert.deepEqual(deriveBandLimits(100), [20, 40, 60, 80, 100]);
  assert.deepEqual(deriveBandLimits(33), [6.6, 13.2, 19.8, 26.4, 33]);
  assert.deepEqual(deriveBandLimits(1), [0.2, 0.4, 0.6, 0.8, 1]);
  assert.deepEqual(deriveBandLimits(90, 3), [30, 60, 90]);
  assert.ok(isValidBandLimits(deriveBandLimits(1)), 'rounded limits still go up');
  assert.throws(() => deriveBandLimits(0.5), /at least 1/);
  assert.throws(() => deriveBandLimits(100, 0), /steps/);
  assert.throws(() => deriveBandLimits(100, MAX_BAND_LIMITS + 1), /steps/);
});

test('parses and checks a single maximum distance', () => {
  assert.equal(parseMaxDistance(' 72,5 '), 72.5);
  assert.equal(parseMaxDistance('100'), 100);
  for (const bad of ['', '0', '0.9', 'far', '-5']) assert.throws(() => parseMaxDistance(bad), /at least 1/);
  assert.equal(isValidMaxDistance(1), true);
  assert.equal(isValidMaxDistance('100'), false);
  assert.equal(isValidMaxDistance(Infinity), false);
});
