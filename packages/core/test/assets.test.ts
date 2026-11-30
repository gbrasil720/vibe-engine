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
  assert.deepEqual(Object.keys(assetMetas({ './assets/sprites/tiles.meta.json': meta })), ['sprites/tiles']);
});
