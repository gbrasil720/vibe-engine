import { test } from 'node:test';
import assert from 'node:assert/strict';
import { World, assetIdOf, assetKindOf, assetRefs, assetUrls, defineComponent, defineSystem, t } from '@vibe-engine/core';

const Icon = defineComponent('Icon', { image: t.asset('image'), frames: t.array(t.asset('image')), model: t.optional(t.asset('model')) });

test('asset ids are paths under assets/ without extension; kinds come from the extension', () => {
  assert.equal(assetIdOf('sprites/coin.png'), 'sprites/coin');
  assert.equal(assetIdOf('models/robot.glb'), 'models/robot');
  assert.equal(assetKindOf('a/b.webp'), 'image');
  assert.equal(assetKindOf('a/b.glb'), 'model');
  assert.equal(assetKindOf('a/b.meta.json'), null);
  assert.equal(assetKindOf('LICENSE.txt'), null);
  assert.throws(() => assetIdOf('Sprites/Coin.png'), /lowercase/);
  assert.deepEqual(assetUrls({ './assets/sprites/coin.png': '/c.png', './assets/notes.txt': '/n.txt' }), { 'sprites/coin': '/c.png' });
});

test('t.asset validates the id format; assetRefs finds references inside arrays and optionals', () => {
  assert.equal(Icon.check({ image: 'sprites/coin', frames: [], model: null }), null);
  assert.match(Icon.check({ image: 'Sprites Coin', frames: [], model: null })!, /Icon.image: expected an asset id/);
  const refs = assetRefs(Icon.fields, { image: 'sprites/a', frames: ['sprites/b', ''], model: 'models/m' }, 'Icon');
  assert.deepEqual(refs, [
    { path: 'Icon.image', id: 'sprites/a', kind: 'image' },
    { path: 'Icon.frames[0]', id: 'sprites/b', kind: 'image' },
    { path: 'Icon.model', id: 'models/m', kind: 'model' },
  ]);
});

test('with a catalog, unknown or wrong-kind assets fail at spawn (with line), add and system writes', () => {
  const w = new World({ assets: { 'sprites/coin': 'image', 'models/robot': 'model' } });
  w.spawn('ok', [Icon({ image: 'sprites/coin' })]);
  assert.throws(() => w.spawn('typo', [Icon({ image: 'sprites/coinn' })]), /Icon.image: unknown asset 'sprites\/coinn' \(did you mean 'sprites\/coin'\?\).*\(at test\/assets.test.ts:\d+\)/);
  assert.throws(() => w.spawn('kind', [Icon({ image: 'models/robot' })]), /asset 'models\/robot' is a model, expected image/);
  w.spawn('bare', []);
  assert.throws(() => w.entity('bare').add(Icon({ frames: ['sprites/nope'] })), /Icon.frames\[0\]: unknown asset/);
  w.addSystems([defineSystem('test.swap', { query: [Icon], update: ({ entities }) => { for (const e of entities) e.write(Icon).image = 'sprites/gone'; } })]);
  assert.throws(() => w.step(1), /system 'test.swap' wrote invalid Icon on 'ok': Icon.image: unknown asset 'sprites\/gone'/);
  // sem catálogo (ex.: testes de unidade), nada é conferido
  new World().spawn('free', [Icon({ image: 'sprites/whatever' })]);
});

test('sprite sheet meta: frame count and rects from the grid (spacing, margin); problems are explicit', async () => {
  const { sheetFrameCount, sheetFrameRect, sheetMetaProblem, assetMetas } = await import('@vibe-engine/core');
  const meta = { frame: { width: 18, height: 18, spacing: 1, margin: 0 } };
  assert.equal(sheetFrameCount(meta, 379, 171), 20 * 9, 'Kenney layout with 1px spacing');
  assert.deepEqual(sheetFrameRect(meta, 379, 21), { x: 19, y: 19, width: 18, height: 18 });
  assert.equal(sheetMetaProblem({ frame: { width: 18, height: 18 }, animations: { coin: { frames: [151], fps: 7 } } }, 360, 162), null);
  assert.match(sheetMetaProblem({ frame: { width: 18, height: 18 }, animations: { coin: { frames: [999] } } }, 360, 162)!, /frame 999 is outside the sheet \(0..179\)/);
  assert.match(sheetMetaProblem({ frame: { width: 400, height: 18 } }, 360, 162)!, /does not fit/);
  assert.match(sheetMetaProblem({}, 1, 1)!, /expected \{ frame/);
  // 9-slice de UI: só `slice`, ou junto com a grade.
  assert.equal(sheetMetaProblem({ slice: 4 }, 16, 16), null);
  assert.equal(sheetMetaProblem({ slice: [2, 3, 2, 3] }, 16, 16), null);
  assert.match(sheetMetaProblem({ slice: 8 }, 16, 16)!, /leaves no middle/);
  assert.match(sheetMetaProblem({ slice: [1, 2] }, 16, 16)!, /slice: expected/);
  assert.equal(sheetFrameRect({ slice: 4 }, 16, 0), null);
  assert.deepEqual(Object.keys(assetMetas({ './assets/sprites/tiles.meta.json': meta })), ['sprites/tiles']);
});

test('audio: play and music become events (headless-testable); ids and values are validated', async () => {
  const { defineScene, defineListener, defineEvent } = await import('@vibe-engine/core');
  const Hit = defineEvent<{ by: string }>('test.hit');
  const w = new World({
    assets: { 'audio/coin': 'audio', 'audio/theme': 'audio', 'sprites/coin': 'image' },
    scenes: {
      level: defineScene({
        music: 'audio/theme',
        systems: [defineSystem('test.sfx', { update: ({ audio, emit, time }) => { if (time.tick === 1) { audio.play('audio/coin', { volume: 0.5, pitch: 1.2 }); emit(Hit, { by: 'x' }); } } })],
        listeners: [defineListener('test.on-hit', (on) => on(Hit, (_p, { audio }) => audio.play('audio/coin', { bus: 'ui' })))],
      }),
    },
  });
  await w.start('level');
  w.step(3);
  const audio = w.observe({ entityIds: [] }).events.filter((e) => e.name.startsWith('audio.')).map((e) => [e.frame, e.name, e.by, e.payload]);
  assert.deepEqual(audio, [
    [0, 'audio.music', 'scene:level', { track: 'audio/theme', volume: 1, fade: 1 }],
    [1, 'audio.played', 'test.sfx', { sound: 'audio/coin', volume: 0.5, pitch: 1.2, bus: 'sfx' }],
    [1, 'audio.played', 'test.on-hit', { sound: 'audio/coin', volume: 1, pitch: 1, bus: 'ui' }],
  ]);
  const bad = (sound: string, opts = {}) => {
    const x = new World({ assets: { 'audio/coin': 'audio', 'sprites/coin': 'image' } });
    x.addSystems([defineSystem('test.bad', { update: ({ audio }) => audio.play(sound, opts) })]);
    return () => x.step(1);
  };
  assert.throws(bad('audio/coyn'), /unknown audio asset \(did you mean 'audio\/coin'\?\)/);
  assert.throws(bad('sprites/coin'), /is a image, not audio/);
  assert.throws(bad('audio/coin', { volume: 2 }), /volume must be in \[0, 1\]/);
  assert.throws(bad('audio/coin', { at: { x: 1, y: Number.NaN } }), /at must be an entity id or \{ x, y, z\? \}/);
});

test('audio: an explicit point goes into the event; a missing entity plays global; an entity without transform fails', () => {
  const w = new World({ assets: { 'audio/coin': 'audio' } });
  w.spawn('bare', []);
  let call = 0;
  const calls = [{ at: { x: 3, y: 4 } }, { at: { x: 1, y: 2, z: -5 } }, { at: 'gone' }];
  w.addSystems([defineSystem('test.at', { update: ({ audio }) => { if (call < calls.length) audio.play('audio/coin', calls[call++]); } })]);
  w.step(3);
  const at = w.observe({ entityIds: [] }).events.filter((e) => e.name === 'audio.played').map((e) => (e.payload as { at?: unknown }).at);
  assert.deepEqual(at, [{ x: 3, y: 4 }, { x: 1, y: 2, z: -5 }, undefined]);
  const x = new World({ assets: { 'audio/coin': 'audio' } });
  x.spawn('bare', []);
  x.addSystems([defineSystem('test.bare', { update: ({ audio }) => audio.play('audio/coin', { at: 'bare' }) })]);
  assert.throws(() => x.step(1), /entity 'bare' has no Transform2D or Transform3D/);
});
