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
