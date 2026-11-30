import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRandom } from '@vibe-engine/core';
import { particleConfig, spawnParticles, stepParticles } from '@vibe-engine/2d';

test('particles: same seed, same burst; they move, age and die; presets are validated', () => {
  const cfg = particleConfig('sparks', { count: 12 });
  const burst = (seed: number) => { const r = createRandom(seed); return spawnParticles(cfg, 100, 50, () => r.float()); };
  assert.deepEqual(burst(7), burst(7), 'deterministic for screenshots');
  assert.notDeepEqual(burst(7), burst(8));
  let list = burst(7);
  assert.equal(list.length, 12);
  const y0 = list.map((p) => p.y);
  list = stepParticles(list, cfg, 0.1);
  assert.ok(list.some((p, i) => p.y !== y0[i]), 'moves');
  for (let i = 0; i < 10; i++) list = stepParticles(list, cfg, 0.1);
  assert.equal(list.length, 0, 'all dead after their lifetime');
  assert.throws(() => particleConfig('glitter'), /unknown particle preset 'glitter' \(presets: dust, sparks, coin, explosion, smoke\)/);
});
