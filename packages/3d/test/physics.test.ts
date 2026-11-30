import { test } from 'node:test';
import assert from 'node:assert/strict';
import { World, defineComponent, defineInput, defineListener, defineSystem, t } from '@vibe-engine/core';
import { BlockGrid, Collider3D, CollisionEnter, Grounded3D, RigidBody3D, Transform3D, TriggerEnter, blockRuns, createPhysics3D, pairWith } from '@vibe-engine/3d';

const Player = defineComponent('Player3D', { speed: t.number({ default: 4 }), jump: t.number({ default: 6 }), coins: t.int() });
const Coin = defineComponent('Coin3D', {});
const controls = defineInput({ move: { type: 'vector2' }, jump: { type: 'button' } });

const Controller = defineSystem('player.controller', {
  query: [Player, RigidBody3D],
  optional: [Grounded3D],
  update({ entities, input }) {
    for (const e of entities) {
      const p = e.read(Player);
      const body = e.write(RigidBody3D);
      const [x, z] = input.vector('move');
      body.velocity.x = x * p.speed;
      body.velocity.z = z * p.speed;
      if (input.pressed('jump') && e.has(Grounded3D)) body.velocity.y = p.jump;
    }
  },
});
const Pickups = defineSystem('gameplay.pickups', {
  stage: 'postPhysics',
  reads: [TriggerEnter],
  update({ world, events }) {
    for (const hit of events.read(TriggerEnter)) {
      const pair = pairWith(world, hit, Player);
      if (!pair?.[1].has(Coin)) continue;
      pair[0].write(Player).coins++;
      world.despawn(pair[1].id);
    }
  },
});

// Chão 6×6 de blocos de 1 m (camada 0) e um degrau de 1 bloco em x=4 (camada 1).
function arena(seed = 1) {
  const w = new World({ seed, input: controls });
  const cells = new Array(6 * 6 * 2).fill(-1);
  for (let i = 0; i < 36; i++) cells[i] = 0;
  cells[4 + 2 * 6 + 36] = 0;
  w.addSystems([Controller, Pickups]);
  w.spawn('arena', [Transform3D(), BlockGrid({ width: 6, depth: 6, height: 2, cells, palette: [{ color: '#888888', collides: true }] })]);
  w.spawn('player', [Transform3D({ position: { x: 1.5, y: 3, z: 2.5 } }), RigidBody3D({ ccd: true }), Collider3D.capsule({ radius: 0.3, height: 1.6, friction: 0 }), Player()]);
  w.spawn('coin', [Transform3D({ position: { x: 3.5, y: 1.8, z: 2.5 } }), Collider3D.sphere({ radius: 0.3, trigger: true }), Coin()]);
  return w;
}

test('3D: a body falls onto the block grid, lands at the right height and gets Grounded3D', async () => {
  const w = arena();
  w.setPhysics(await createPhysics3D());
  w.step(90);
  const p = w.entity('player');
  assert.ok(p.has(Grounded3D));
  assert.ok(Math.abs(p.read(Transform3D).position.y - (1 + 0.8)) < 0.02, `stands on y=1 (capsule half-height 0.8), got ${p.read(Transform3D).position.y}`);
});

test('3D: input moves the player into a trigger (coin), a step blocks it, jumping only when grounded', async () => {
  const w = arena();
  w.setPhysics(await createPhysics3D());
  const hits: string[] = [];
  w.addListeners([defineListener('test.hits', (on) => on(CollisionEnter, (c) => hits.push(`${c.a}+${c.b}`)))]);
  w.step(60);
  w.input.set('move', [1, 0]);
  w.step(90);
  const p = w.entity('player');
  assert.equal(p.read(Player).coins, 1, 'walked through the coin');
  assert.ok(p.read(Transform3D).position.x < 4 - 0.25, 'the 1-block step stops it');
  assert.ok(hits.includes('player+arena'), 'contact names the block grid entity');
  w.input.press('jump');
  w.step(2);
  assert.ok(p.read(RigidBody3D).velocity.y > 4, 'jumped');
  assert.equal(p.has(Grounded3D), false);
});

test('3D: same seed and inputs give the same hash; blockRuns merges runs along x', async () => {
  const run = async () => {
    const w = arena(5);
    w.setPhysics(await createPhysics3D());
    w.input.set('move', [0.7, 0.4]);
    w.step(50);
    w.input.press('jump');
    w.step(100);
    return w.hash();
  };
  assert.equal(await run(), await run());
  const g = { cellSize: 1, width: 3, depth: 1, height: 1, cells: [0, 0, -1], palette: [{ color: '#000000', collides: true }], version: 0 };
  assert.deepEqual(blockRuns(g), [{ x: 0, y: 0, z: 0, length: 2 }]);
});
