import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SPATIAL_DEFAULTS, distanceGain, spatial2D, toWebAudio } from '../src/spatial.ts';

const o = { refDistance: 100, maxDistance: 1000, rolloff: 1 };

test('distanceGain: full volume up to refDistance, inverse falloff, stops falling at maxDistance', () => {
  assert.equal(distanceGain(0, o), 1);
  assert.equal(distanceGain(100, o), 1);
  assert.equal(distanceGain(200, o), 0.5);
  assert.equal(distanceGain(5000, o), distanceGain(1000, o));
  assert.equal(distanceGain(200, { ...o, rolloff: 0 }), 1, 'rolloff 0 = no attenuation');
});

test('spatial2D: pan by horizontal offset in half-screens (clamped), gain by distance to the view center', () => {
  const l = { x: 500, y: 300, halfWidth: 480 };
  assert.deepEqual(spatial2D({ x: 500, y: 300 }, l, o), { pan: 0, gain: 1 });
  assert.equal(spatial2D({ x: 260, y: 300 }, l, o).pan, -0.5, 'left half of the left side');
  assert.equal(spatial2D({ x: 980, y: 300 }, l, o).pan, 1, 'right edge = full right');
  assert.equal(spatial2D({ x: 3000, y: 300 }, l, o).pan, 1, 'off-screen stays clamped');
  assert.equal(spatial2D({ x: 500, y: 500 }, l, o).gain, 0.5, 'straight below: centered but quieter');
});

test('toWebAudio flips z (left-handed renderer to right-handed Web Audio); 2D points get z 0', () => {
  assert.deepEqual(toWebAudio({ x: 1, y: 2, z: 3 }), { x: 1, y: 2, z: -3 });
  assert.equal(toWebAudio({ x: 1, y: 2 }).z === 0, true);
  assert.ok(SPATIAL_DEFAULTS['3d'].refDistance < SPATIAL_DEFAULTS['2d'].refDistance, 'meters vs pixels');
});
