import { test } from 'node:test';
import assert from 'node:assert/strict';
import { World, defineComponent, defineInput, defineListener, defineSystem, t } from '@vibe-engine/core';
import { Collider2D, CollisionEnter, Grounded, RigidBody2D, Transform2D, TriggerEnter, createPhysics2D, pairWith } from '@vibe-engine/2d';

const Player = defineComponent('Player', { speed: t.number({ default: 160 }), jump: t.number({ default: 420 }), coins: t.int() });
const Coin = defineComponent('Coin', {});
const controls = defineInput({ move: { type: 'axis' }, jump: { type: 'button' } });

const Controller = defineSystem('player.controller', {
  query: [Player, RigidBody2D],
  optional: [Grounded],
  update({ entities, input }) {
    for (const e of entities) {
      const p = e.read(Player);
      const body = e.write(RigidBody2D);
      body.velocity.x = input.axis('move') * p.speed;
      if (input.pressed('jump') && e.has(Grounded)) body.velocity.y = -p.jump;
    }
  },
});

const Pickups = defineSystem('gameplay.pickups', {
  stage: 'postPhysics',
  reads: [TriggerEnter],
  update({ world, events }) {
    for (const hit of events.read(TriggerEnter)) {
      const pair = pairWith(world, hit, Player);
      if (!pair || !pair[1].has(Coin)) continue;
      pair[0].write(Player).coins++;
      world.despawn(pair[1].id);
    }
  },
});

async function level(seed = 1) {
  const w = new World({ seed, input: controls });
  w.setPhysics(await createPhysics2D());
  w.addSystems([Controller, Pickups]);
  w.spawn('ground', [Transform2D({ x: 480, y: 300 }), Collider2D.box({ width: 960, height: 32 })]);
  w.spawn('player', [Transform2D({ x: 64, y: 200 }), RigidBody2D({ ccd: true }), Collider2D.box({ width: 24, height: 32, friction: 0 }), Player()]);
  w.spawn('coin-1', [Transform2D({ x: 200, y: 268 }), Collider2D.circle({ radius: 8, trigger: true }), Coin()]);
  return w;
}

test('a dynamic body falls, lands, and gets Grounded; positions are in pixels', async () => {
  const w = await level();
  w.step(90);
  const p = w.entity('player');
  assert.ok(p.has(Grounded), 'player should be grounded');
  assert.ok(Math.abs(p.read(Transform2D).y - 268) < 1, `player should rest on the ground at y≈268, got ${p.read(Transform2D).y}`);
  assert.ok(Math.abs(p.read(RigidBody2D).velocity.y) < 1);
});

test('collision events carry a normal; listeners see them', async () => {
  const heard: Array<{ a: string; b: string; normal: { x: number; y: number } }> = [];
  const w = await level();
  w.addListeners([defineListener('test.contacts', (on) => on(CollisionEnter, (c) => heard.push(c)))]);
  w.step(90);
  assert.equal(heard.length, 1);
  assert.equal(heard[0]!.a, 'ground');
  assert.equal(heard[0]!.b, 'player');
  assert.ok(Math.abs(Math.abs(heard[0]!.normal.y) - 1) < 1e-3, 'vertical contact normal');
});

test('input moves the player into a trigger: TriggerEnter → gameplay rule → despawn', async () => {
  const w = await level();
  w.step(60);
  w.input.set('move', 1);
  w.step(70);
  assert.equal(w.entity('player').read(Player).coins, 1);
  assert.equal(w.exists('coin-1'), false);
  assert.ok(w.entity('player').read(Transform2D).x > 200);
});

test('jumping only works when grounded', async () => {
  const w = await level();
  w.step(60);
  w.input.press('jump');
  w.step(2);
  assert.ok(w.entity('player').read(RigidBody2D).velocity.y < -300, 'jumped');
  assert.equal(w.entity('player').has(Grounded), false);
  w.step(5);
  const vy = w.entity('player').read(RigidBody2D).velocity.y;
  w.input.press('jump'); // in the air: ignored
  w.step(1);
  assert.ok(w.entity('player').read(RigidBody2D).velocity.y > vy, 'no air jump: gravity keeps pulling');
});

test('teleporting by writing Transform2D moves the body; despawn removes it', async () => {
  const w = await level();
  w.step(10);
  w.entity('player').write(Transform2D).x = 600;
  w.step(1);
  assert.ok(Math.abs(w.entity('player').read(Transform2D).x - 600) < 0.5);
  w.despawn('ground');
  w.step(60);
  assert.ok(w.entity('player').read(Transform2D).y > 400, 'falls without the ground');
});

test('same seed and inputs give the same hash (deterministic Rapier build)', async () => {
  const run = async () => {
    const w = await level(7);
    w.input.set('move', 1);
    w.step(40);
    w.input.press('jump');
    w.step(200);
    return w.hash();
  };
  assert.equal(await run(), await run());
});

test('friction 0 slides along a wall: pushing into it mid-air does not slow the fall (combine = min)', async () => {
  const w = new World({ input: controls });
  w.setPhysics(await createPhysics2D());
  w.addSystems([Controller]);
  w.spawn('wall', [Transform2D({ x: 200, y: 0 }), Collider2D.box({ width: 32, height: 600 })]);
  w.spawn('player', [Transform2D({ x: 172, y: -200 }), RigidBody2D(), Collider2D.box({ width: 24, height: 32, friction: 0 }), Player()]);
  w.input.set('move', 1); // empurrando contra a parede
  w.step(30);
  const vy = w.entity('player').read(RigidBody2D).velocity.y;
  assert.ok(vy > 980 * 0.5 * 0.9, `free fall while touching the wall, got vy=${vy}`);
});

test('tilemap: solid tiles become colliders (one per horizontal run); bodies land on them and get Grounded', async () => {
  const { Tilemap, solidRuns } = await import('@vibe-engine/2d');
  const ground = [
    -1, -1, -1, -1, -1, -1,
    -1, -1, -1, -1, 5, 5,
    1, 2, 2, 3, -1, -1,
  ];
  const map = { tileset: '', tileWidth: 16, tileHeight: 16, width: 6, height: 3, layers: [{ name: 'ground', tiles: ground, collides: true, z: 0 }, { name: 'decor', tiles: ground.map(() => 7), collides: false, z: 1 }], version: 0 };
  assert.deepEqual(solidRuns(map), [{ cx: 4, cy: 1, length: 2 }, { cx: 0, cy: 2, length: 4 }], 'decor does not collide');

  const w = new World({ input: controls });
  w.setPhysics(await createPhysics2D());
  w.spawn('level', [Transform2D({ x: 100, y: 100 }), Tilemap(map)]);
  w.spawn('box', [Transform2D({ x: 132, y: 60 }), RigidBody2D(), Collider2D.box({ width: 12, height: 12 })]);
  const hits: string[] = [];
  w.addListeners([defineListener('test.hits', (on) => on(CollisionEnter, (c) => hits.push(`${c.a}+${c.b}`)))]);
  w.step(60);
  const box = w.entity('box');
  assert.ok(box.has(Grounded), 'grounded on a tile');
  assert.ok(Math.abs(box.read(Transform2D).y - (100 + 32 - 6)) < 0.5, `rests on top of row 2 (y=132), got ${box.read(Transform2D).y}`);
  assert.deepEqual(hits, ['box+level'], 'contact names the tilemap entity');

  // Tirar os tiles em runtime (incrementando version) remove o chão.
  const tm = w.entity('level').write(Tilemap);
  tm.layers[0]!.tiles = tm.layers[0]!.tiles.map(() => -1);
  tm.version++;
  w.step(30);
  assert.ok(w.entity('box').read(Transform2D).y > 150, 'falls after the tiles are removed');
});

test('tilemapFromTiled converts a Tiled JSON map (gids → frames, empty = -1, collision layers)', async () => {
  const { tilemapFromTiled } = await import('@vibe-engine/2d');
  const tiled = {
    width: 3, height: 2, tilewidth: 18, tileheight: 18, infinite: false,
    tilesets: [{ firstgid: 1 }],
    layers: [
      { type: 'tilelayer', name: 'ground', data: [0, 0, 0, 2, 3, 0x80000004] },
      { type: 'objectgroup', name: 'spawns' },
      { type: 'tilelayer', name: 'decor', data: [125, 0, 0, 0, 0, 0] },
    ],
  };
  const tm = tilemapFromTiled(tiled, { tileset: 'sprites/tiles', collides: ['ground'] });
  assert.deepEqual(tm.layers.map((l) => [l.name, l.tiles, l.collides]), [['ground', [-1, -1, -1, 1, 2, 3], true], ['decor', [124, -1, -1, -1, -1, -1], false]]);
  assert.throws(() => tilemapFromTiled(tiled, { tileset: 'x', collides: ['walls'] }), /no tile layer named 'walls'/);
  assert.throws(() => tilemapFromTiled({ ...tiled, layers: [{ type: 'tilelayer', name: 'g', data: 'eJw=', encoding: 'base64' }] }, { tileset: 'x' }), /CSV/);
});

test('tilemapFromGrid: autotile by neighbors, fixed frames by name, collision layers', async () => {
  const { defineMap } = await import('@vibe-engine/core');
  const { tilemapFromGrid, autotile, edges, solidRuns } = await import('@vibe-engine/2d');
  const m = defineMap('grid-test', { legend: { '#': 'ground', '=': 'plank', g: 'grass' }, rows: ['g.==', '###.', '###.'] });
  const set = (base: number) => ({ single: base, left: base + 1, mid: base + 2, right: base + 3 });
  const tm = tilemapFromGrid(m, {
    tileset: 'sprites/tiles', tileWidth: 18,
    layers: {
      ground: { match: 'ground', collides: true, tiles: autotile({ alone: set(0), top: set(20), middle: set(120), bottom: set(140) }) },
      planks: { match: 'plank', collides: true, tiles: edges({ single: 47, left: 48, mid: 49, right: 50 }) },
      decor: { match: 'grass', tiles: { grass: 124 } },
    },
  });
  const g = tm.layers[0]!.tiles;
  assert.deepEqual(g.slice(4, 8), [21, 22, 23, -1], 'top row: grass with dirt below, left/mid/right');
  assert.deepEqual(g.slice(8, 12), [141, 142, 143, -1], 'bottom row');
  assert.deepEqual(tm.layers[1]!.tiles.slice(0, 4), [-1, -1, 48, 50]);
  assert.equal(tm.layers[2]!.tiles[0], 124);
  assert.equal(tm.layers[2]!.collides, false);
  assert.deepEqual(solidRuns(tm), [{ cx: 2, cy: 0, length: 2 }, { cx: 0, cy: 1, length: 3 }, { cx: 0, cy: 2, length: 3 }]);
  assert.throws(() => tilemapFromGrid(m, { tileset: 'x', tileWidth: 18, layers: { d: { match: ['grass', 'plank'], tiles: { grass: 1 } } } }), /no tile for '=' \(plank\) at row 0 col 2/);
});

test('solidOutline: only solid/empty borders, straight runs merged, corners shared (like a composite collider)', async () => {
  const { solidOutline } = await import('@vibe-engine/2d');
  const grid = (rows: string[]) => ({ tileset: '', tileWidth: 16, tileHeight: 16, width: rows[0]!.length, height: rows.length, layers: [{ name: 'g', tiles: rows.join('').split('').map((c) => (c === '#' ? 1 : -1)), collides: true, z: 0 }], version: 0 });
  const block = solidOutline(grid(['##', '##']));
  assert.equal(block.segments.length, 4, 'a 2×2 block is 4 edges, no inner seams');
  assert.equal(block.vertices.length, 4, 'corners are shared');
  const l = solidOutline(grid(['#..', '#..', '###']));
  assert.equal(l.segments.length, 6, 'an L shape is 6 edges');
  assert.equal(solidOutline(grid(['...'])).segments.length, 0);
});

test('tilemap: sliding down a tall wall while pushing into it never snags on the seams between rows', async () => {
  const { Tilemap } = await import('@vibe-engine/2d');
  const rows = 14;
  const tiles: number[] = [];
  for (let y = 0; y < rows; y++) for (let x = 0; x < 6; x++) tiles.push(x === 0 || y === rows - 1 ? 1 : -1); // parede à esquerda, chão embaixo
  const w = new World({ input: controls });
  w.setPhysics(await createPhysics2D({ gravity: { x: 0, y: 900 } }));
  w.spawn('level', [Transform2D({ x: 0, y: 0 }), Tilemap({ tileset: '', tileWidth: 16, tileHeight: 16, width: 6, height: rows, layers: [{ name: 'g', tiles, collides: true, z: 0 }], version: 0 })]);
  w.spawn('box', [Transform2D({ x: 23, y: 20 }), RigidBody2D({ lockRotation: true }), Collider2D.box({ width: 14, height: 18, friction: 0 })]);
  let prevVy = 0;
  for (let i = 0; i < 25; i++) {
    w.entity('box').write(RigidBody2D).velocity.x = -120; // empurrando contra a parede
    w.step(1);
    const vy = w.entity('box').read(RigidBody2D).velocity.y;
    assert.ok(vy >= prevVy - 0.5, `tick ${i}: falling speed dropped from ${prevVy.toFixed(1)} to ${vy.toFixed(1)} (snagged on a seam)`);
    prevVy = vy;
  }
  assert.ok(w.entity('box').read(Transform2D).y > 85, 'kept falling along the wall (~78 px in 25 ticks)');
});
