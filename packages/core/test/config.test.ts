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
  defineConfig({ dimension: '2d', net: { lagCompensation: false } });
  defineConfig({ dimension: '2d', net: { lagCompensation: { maxTicks: 20, tolerance: { px: 24 } } } });
  assert.throws(() => defineConfig({ dimension: '2d', net: { lagCompensation: { maxTicks: -1 } } }), /net\.lagCompensation: expected false or/);
  assert.throws(() => defineConfig({ dimension: '2d', net: { lagCompensation: true as never } }), /net\.lagCompensation/);
  defineConfig({ dimension: '3d', audio: { volumes: { sfx: 0.8 }, refDistance: 4, maxDistance: 40, rolloff: 1.5 } });
  assert.throws(() => defineConfig({ dimension: '2d', audio: { volumes: { sfx: 2 } } }), /audio: expected/);
  assert.throws(() => defineConfig({ dimension: '2d', audio: { refDistance: 100, maxDistance: 50 } }), /maxDistance\?: number ≥ refDistance/);
  assert.throws(() => defineConfig({ dimension: '2d', audio: { rollof: 1 } as never }), /audio: expected/);
  defineConfig({ dimension: '2d', agent: { capabilities: ['read', 'run'], limits: { timeout: 60, cpu: 0 } } });
  assert.throws(() => defineConfig({ dimension: '2d', agent: { limits: { timeout: -1 } } }), /agent: expected/);
  assert.throws(() => defineConfig({ dimension: '2d', agent: { capabilities: 'read' as never } }), /agent: expected/);
});

test('ui theme: known keys and props, states one level deep', () => {
  const ok = defineConfig({ dimension: '2d', ui: { font: 'fonts/pixel', color: '#fff', styles: { button: { size: 18, skin: 'ui/button', skinScale: 3, hover: { scale: 1.04 }, pressed: { scale: 0.96 } }, 'big-title': { size: 40, enter: 'pop' } } } });
  assert.equal(ok.ui!.styles!.button!.size, 18);
  assert.throws(() => defineConfig({ dimension: '2d', ui: { colour: '#fff' } as never }), /ui: unknown key 'colour'/);
  assert.throws(() => defineConfig({ dimension: '2d', ui: { styles: { button: { sise: 3 } as never } } }), /ui: styles.button: unknown property 'sise'/);
  assert.throws(() => defineConfig({ dimension: '2d', ui: { styles: { button: { hover: { hover: {} } } as never } } }), /styles.button.hover: unknown property 'hover'/);
  assert.throws(() => defineConfig({ dimension: '2d', ui: { styles: { button: { enter: 'spin' } as never } } }), /styles.button.enter: invalid value "spin"/);
  assert.throws(() => defineConfig({ dimension: '2d', ui: { styles: { Title: {} } } }), /kebab-case/);
});
