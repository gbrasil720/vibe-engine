import { test } from 'node:test';
import assert from 'node:assert/strict';
import { defineConfig } from '@vibe-engine/core';

test('defineConfig validates keys, dimension, tickRate, startScene, input and gravity', () => {
  const ok = defineConfig({ dimension: '2d', tickRate: 30, startScene: 'level-1', input: './src/controls.input.ts', physics: { gravity: [0, 980] } });
  assert.equal(ok.tickRate, 30);
  assert.throws(() => defineConfig({ dimension: '2d', scenes: [] } as never), /unknown key 'scenes'/);
  assert.throws(() => defineConfig({ dimension: '4d' } as never), /dimension: expected '2d' or '3d'/);
  assert.throws(() => defineConfig({ dimension: '2d', tickRate: 0 }), /tickRate: expected a positive integer/);
  assert.throws(() => defineConfig({ dimension: '2d', startScene: 'Level1' }), /startScene: expected a kebab-case/);
  assert.throws(() => defineConfig({ dimension: '2d', input: './keys.ts' }), /\*\.input\.ts/);
  assert.throws(() => defineConfig({ dimension: '2d', physics: { gravity: [0, 1, 2] } }), /physics\.gravity: expected \[x, y\]/);
});
