/** Multiplayer com física Rapier 2D (#46): predição + reconciliação convergem com o servidor. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { World, defineComponent, defineInput, defineListener, defineScene, defineSystem, t } from '@vibe-engine/core';
import { Collider2D, RigidBody2D, Transform2D, createPhysics2D } from '@vibe-engine/2d';
import { NetPlayerJoined, createClock, createLoopback, createNetClient, createNetServer } from '@vibe-engine/net';

const controls = defineInput({ move: { type: 'axis' }, jump: { type: 'button' } });
const Runner = defineComponent('NetRunner', { owner: t.string() });

const level = defineScene({
  systems: [
    defineSystem('runner.control', {
      query: [Runner, RigidBody2D],
      update({ entities, inputOf }) {
        for (const e of entities) {
          const input = inputOf(e.read(Runner).owner);
          const body = e.write(RigidBody2D);
          body.velocity.x = input.axis('move') * 120;
          if (input.pressed('jump')) body.velocity.y = -300;
        }
      },
    }),
  ],
  listeners: [defineListener('runner.join', (on) => on(NetPlayerJoined, ({ player }, { world }) => {
    world.spawn(`runner-${player}`, [Transform2D({ x: player === 'p1' ? 100 : 200, y: 100 }), RigidBody2D({ lockRotation: true }), Collider2D.box({ width: 16, height: 24, friction: 0 }), Runner({ owner: player })]);
  }))],
  setup({ spawn }) {
    spawn('ground', [Transform2D({ x: 300, y: 300 }), RigidBody2D({ type: 'fixed' }), Collider2D.box({ width: 600, height: 20 })]);
  },
});

const newWorld = async () => {
  const w = new World({ seed: 9, input: controls, scenes: { level } });
  w.setPhysics(await createPhysics2D({ gravity: { x: 0, y: 900 } }));
  await w.start('level');
  return w;
};

test('physics: a predicted runner (walk, jump, land) ends where the server says, within a pixel', async () => {
  const clock = createClock();
  const sw = await newWorld();
  const server = createNetServer(sw);
  const clients = await Promise.all([1, 2].map(async (seed) => {
    const net = createLoopback(clock, { latencyMs: 50, jitterMs: 15, seed });
    server.connect(net.server);
    const world = await newWorld();
    return { world, client: createNetClient(world, net.client) };
  }));
  const positions = new Map<number, Record<string, { x: number; y: number }>>();
  const run = (n: number) => {
    for (let i = 0; i < n; i++) {
      clock.advance(1000 / 60);
      server.tick();
      positions.set(sw.frame, Object.fromEntries(sw.query(Runner).map((e) => [e.id, { x: e.read(Transform2D).x, y: e.read(Transform2D).y }])));
      for (const c of clients) c.client.tick();
    }
  };
  const [a, b] = clients as [typeof clients[0], typeof clients[0]];
  run(60);
  a.client.input.set('move', 1);
  b.client.input.set('move', -1);
  run(30);
  a.client.input.press('jump');
  run(40);
  a.client.input.set('move', 0);
  b.client.input.set('move', 0);
  run(90);
  assert.ok(sw.entity('runner-p1').read(Transform2D).x > 150, 'p1 walked right on the server');
  for (const c of clients) {
    const frame = c.world.frame;
    const mine = Object.fromEntries(c.world.query(Runner).map((e) => [e.id, { x: e.read(Transform2D).x, y: e.read(Transform2D).y }]));
    run(20);
    for (const [id, p] of Object.entries(mine)) {
      const s = positions.get(frame)![id]!;
      assert.ok(Math.hypot(p.x - s.x, p.y - s.y) < 1, `${c.client.player}: ${id} at tick ${frame} is (${p.x.toFixed(2)}, ${p.y.toFixed(2)}), server (${s.x.toFixed(2)}, ${s.y.toFixed(2)})`);
    }
  }
});

test('smoothing: a small server correction becomes a visual offset that slides to zero; a big one (respawn) snaps', async () => {
  const clock = createClock();
  const sw = await newWorld();
  const server = createNetServer(sw);
  const net = createLoopback(clock, { latencyMs: 30, seed: 4 });
  server.connect(net.server);
  const cw = await newWorld();
  const c = createNetClient(cw, net.client);
  const run = (n: number) => { for (let i = 0; i < n; i++) { clock.advance(1000 / 60); server.tick(); c.tick(); } };
  run(60);
  cw.entity('runner-p1').write(Transform2D).x += 10; // erro de predição de 10 px
  const shown = cw.entity('runner-p1').read(Transform2D).x;
  for (let i = 0; i < 12 && c.stats.corrections === 0; i++) run(1);
  const off = cw.visualOffsets.get('runner-p1');
  // O tick da correção já tira a primeira fatia (×0,88): o deslocamento some sozinho, com ou sem renderer.
  assert.ok(off && Math.abs(off.x - 10 * 0.88) < 1, `offset carries the 10 px correction (got ${off?.x})`);
  assert.ok(Math.abs(cw.entity('runner-p1').read(Transform2D).x - (shown - 10)) < 1, 'state is the server\'s');
  assert.ok(c.stats.corrections >= 1);
  run(70);
  assert.equal(cw.visualOffsets.has('runner-p1'), false, 'the offset slid to zero');
  cw.visualOffsets.clear();
  cw.entity('runner-p1').write(Transform2D).x += 200; // longe demais: é teletransporte
  run(6);
  assert.equal(cw.visualOffsets.has('runner-p1'), false, 'big corrections snap');
});
