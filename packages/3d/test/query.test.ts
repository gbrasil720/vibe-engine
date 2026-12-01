/** raycast3D/overlap3D: esfera, caixa girada, cápsula e BlockGrid. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { World } from '@vibe-engine/core';
import { BlockGrid, Collider3D, Transform3D, overlap3D, raycast3D } from '@vibe-engine/3d';

const near = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-9, `${a} ≈ ${b}`);

function arena() {
  const w = new World({ seed: 1 });
  // Parede de blocos em x = 10 (células 1 m), 4×4 em y/z.
  const width = 12, depth = 4, height = 4;
  const cells = Array.from({ length: width * depth * height }, (_, i) => (i % width === 10 ? 0 : -1));
  w.spawn('grid', [Transform3D({ position: { x: 0, y: 0, z: -2 } }), BlockGrid({ width, depth, height, cells, palette: [{ color: '#888888', collides: true }] })]);
  w.spawn('ball', [Transform3D({ position: { x: 3, y: 1, z: 0 } }), Collider3D.sphere({ radius: 0.5 })]);
  const s = Math.SQRT1_2; // 90° em y
  w.spawn('crate', [Transform3D({ position: { x: 6, y: 1, z: 0 }, rotation: { x: 0, y: s, z: 0, w: s } }), Collider3D.box({ size: { x: 2, y: 1, z: 1 } })]);
  w.spawn('hero', [Transform3D({ position: { x: 3, y: 1, z: 3 } }), Collider3D.capsule({ radius: 0.3, height: 1.6 })]);
  w.step(1);
  return w;
}

test('raycast3D: sphere, rotated box, capsule and block wall', () => {
  const w = arena();
  const ball = raycast3D(w, { from: { x: 0, y: 1, z: 0 }, dir: { x: 1, y: 0, z: 0 }, range: 50 });
  assert.equal(ball?.entity, 'ball');
  near(ball!.point.x, 2.5);
  // A caixa de 2 m em x está girada 90°: em x ela tem 1 m (de 5,5 a 6,5).
  const crate = raycast3D(w, { from: { x: 0, y: 1, z: 0 }, dir: { x: 1, y: 0, z: 0 }, range: 50, ignore: ['ball'] });
  assert.equal(crate?.entity, 'crate');
  near(crate!.point.x, 5.5);
  near(crate!.normal.x, -1);
  const wall = raycast3D(w, { from: { x: 0, y: 1, z: 0 }, dir: { x: 1, y: 0, z: 0 }, range: 50, filter: () => false });
  assert.equal(wall?.entity, 'grid');
  near(wall!.point.x, 10);
  // Cápsula de lado (cilindro) e por cima (esfera da ponta: topo em 1 + 0,8).
  const side = raycast3D(w, { from: { x: 0, y: 1, z: 3 }, dir: { x: 1, y: 0, z: 0 }, range: 50 });
  assert.equal(side?.entity, 'hero');
  near(side!.point.x, 2.7);
  const top = raycast3D(w, { from: { x: 3, y: 5, z: 3 }, dir: { x: 0, y: -1, z: 0 }, range: 50 });
  assert.equal(top?.entity, 'hero');
  near(top!.point.y, 1.8);
});

test('overlap3D: sphere and cone; blocks protect', () => {
  const w = arena();
  assert.deepEqual(overlap3D(w, { at: { x: 3, y: 1, z: 1.5 }, radius: 2 }).map((h) => h.entity), ['ball', 'hero']);
  assert.deepEqual(overlap3D(w, { at: { x: 3, y: 1, z: 1.5 }, radius: 2, dir: { x: 0, y: 0, z: 1 }, angle: 0.5 }).map((h) => h.entity), ['hero']);
  w.spawn('behind', [Transform3D({ position: { x: 11.5, y: 1, z: 0 } }), Collider3D.sphere({ radius: 0.4 })]);
  w.step(1);
  assert.deepEqual(overlap3D(w, { at: { x: 9.5, y: 1, z: 0 }, radius: 2 }).map((h) => h.entity), []);
  assert.deepEqual(overlap3D(w, { at: { x: 9.5, y: 1, z: 0 }, radius: 2, walls: false }).map((h) => h.entity), ['behind']);
});
