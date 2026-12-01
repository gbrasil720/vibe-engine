import { test } from 'node:test';
import assert from 'node:assert/strict';
import { World, defineListener, defineSystem } from '@vibe-engine/core';
import { Collider2D, CollisionEnter, CollisionExit, Grounded, RigidBody2D, Tilemap, TilesDestroyed, Transform2D, createPhysics2D, destroyTiles, solidOutline } from '@vibe-engine/2d';
import { outlineIn, solidMask } from '../src/components.ts';

const T = 16;
/** Mapa de texto: '#' chão, '%' rocha (camada indestrutível), '.' vazio. */
function map(rows: string[]) {
  const width = rows[0]!.length;
  const cells = rows.join('').split('');
  return {
    tileset: '', tileWidth: T, tileHeight: T, width, height: rows.length, version: 0, indestructible: ['bedrock'],
    layers: [
      { name: 'ground', tiles: cells.map((c) => (c === '#' ? 1 : -1)), collides: true, z: 0 },
      { name: 'bedrock', tiles: cells.map((c) => (c === '%' ? 2 : -1)), collides: true, z: 0 },
    ],
  };
}

test('destroyTiles removes the cells whose center is in the circle, skips indestructible layers, bumps version and emits the cells', () => {
  const w = new World({ seed: 1 });
  const heard: Array<{ map: string; cells: unknown[] }> = [];
  w.addListeners([defineListener('test.heard', (on) => on(TilesDestroyed, (p) => heard.push(p)))]);
  w.addSystems([defineSystem('test.boom', {
    update({ world, emit, time }) {
      if (time.tick === 0) destroyTiles(world.entity('level'), { x: 100 + 2 * T + T / 2, y: 50 + 1 * T + T / 2, radius: 17 }, emit);
    },
  })]);
  w.spawn('level', [Transform2D({ x: 100, y: 50 }), Tilemap(map([
    '#####',
    '##%##',
    '#####',
  ]))]);
  w.step(1);
  const tm = w.entity('level').read(Tilemap);
  const rows = [0, 1, 2].map((y) => [0, 1, 2, 3, 4].map((x) => (tm.layers[0]!.tiles[y * 5 + x]! >= 0 ? '#' : tm.layers[1]!.tiles[y * 5 + x]! >= 0 ? '%' : '.')).join(''));
  assert.deepEqual(rows, ['##.##', '#.%.#', '##.##'], 'a plus around the center (diagonals are 22.6 px away); the bedrock in the middle stays');
  assert.equal(tm.version, 1);
  assert.equal(heard.length, 1);
  assert.deepEqual(heard[0]!.cells, [{ x: 2, y: 0, layer: 'ground', frame: 1 }, { x: 1, y: 1, layer: 'ground', frame: 1 }, { x: 3, y: 1, layer: 'ground', frame: 1 }, { x: 2, y: 2, layer: 'ground', frame: 1 }]);
  assert.equal(heard[0]!.map, 'level');

  // Nada a remover: sem evento e sem mudar version.
  assert.deepEqual(destroyTiles(w.entity('level'), { x: 0, y: 0, radius: 4 }), []);
  assert.equal(w.entity('level').read(Tilemap).version, 1);
});

test('chunk outlines put together cover exactly the whole-map outline (no fake edges at chunk borders)', () => {
  const rows: string[] = [];
  for (let y = 0; y < 40; y++) rows.push(Array.from({ length: 70 }, (_, x) => ((x * 7 + y * 13) % 5 < 2 || y > 30 ? '#' : '.')).join(''));
  const tm = map(rows);
  const length = (o: ReturnType<typeof solidOutline>) => o.segments.reduce((sum, [a, b]) => sum + Math.abs(o.vertices[a]!.x - o.vertices[b]!.x) + Math.abs(o.vertices[a]!.y - o.vertices[b]!.y), 0);
  const mask = solidMask(tm);
  let total = 0;
  for (let y0 = 0; y0 < tm.height; y0 += 32) for (let x0 = 0; x0 < tm.width; x0 += 32) total += length(outlineIn(mask, tm.width, tm.height, { x0, y0, x1: Math.min(tm.width, x0 + 32), y1: Math.min(tm.height, y0 + 32) }));
  assert.equal(total, length(solidOutline(tm)));
});

async function arena() {
  const rows = [
    ...Array.from({ length: 6 }, () => '.'.repeat(48)),
    '#'.repeat(48),
    '#'.repeat(48),
    '%'.repeat(48),
  ];
  const w = new World({ seed: 1 });
  w.setPhysics(await createPhysics2D({ gravity: { x: 0, y: 900 } }));
  w.spawn('level', [Transform2D({ x: 0, y: 0 }), Tilemap(map(rows))]);
  return w;
}

test('a body standing on the ground falls into the hole an explosion opens, and stops on the bedrock', async () => {
  const w = await arena();
  const x = 33 * T; // ao lado da borda entre dois chunks (32 tiles)
  w.spawn('box', [Transform2D({ x, y: 6 * T - 9 }), RigidBody2D(), Collider2D.box({ width: 14, height: 18, friction: 0 })]);
  w.step(30);
  assert.ok(w.entity('box').has(Grounded), 'stands on the ground first');
  destroyTiles(w.entity('level'), { x, y: 7 * T, radius: 30 });
  w.step(40);
  const y = w.entity('box').read(Transform2D).y;
  assert.ok(Math.abs(y - (8 * T - 9)) < 1, `fell two rows into the hole and rests on the bedrock (y≈${8 * T - 9}), got ${y}`);
  assert.ok(w.entity('box').has(Grounded));
});

test('walking across a chunk border neither snags nor repeats the contact events with the tilemap', async () => {
  const w = await arena();
  const events: string[] = [];
  w.addListeners([defineListener('test.contacts', (on) => {
    on(CollisionEnter, (c) => events.push(`enter ${c.a}+${c.b}`));
    on(CollisionExit, (c) => events.push(`exit ${c.a}+${c.b}`));
  })]);
  w.spawn('box', [Transform2D({ x: 28 * T, y: 6 * T - 9 }), RigidBody2D(), Collider2D.box({ width: 14, height: 18, friction: 0 })]);
  w.step(20);
  for (let i = 0; i < 60; i++) {
    w.entity('box').write(RigidBody2D).velocity.x = 130;
    w.step(1);
    if (i > 5) assert.ok(w.entity('box').read(RigidBody2D).velocity.x > 129, `tick ${i}: slowed down to ${w.entity('box').read(RigidBody2D).velocity.x} at x=${w.entity('box').read(Transform2D).x} (snagged)`);
  }
  assert.ok(w.entity('box').read(Transform2D).x > 34 * T, 'crossed the border at x = 32 tiles');
  // Recriar o chunk embaixo dele (explosão longe, no mesmo chunk) também não gera enter/exit.
  destroyTiles(w.entity('level'), { x: 44 * T, y: 7 * T, radius: 10 });
  w.step(2);
  assert.deepEqual(events, ['enter box+level'], 'one contact with the tilemap, however many colliders it has');
});
