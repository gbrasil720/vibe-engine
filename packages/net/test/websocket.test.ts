/** Transporte real (#46): servidor Node com `ws` e dois clientes com o WebSocket nativo, no mesmo processo. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { World, defineComponent, defineInput, defineListener, defineScene, defineSystem, t } from '@vibe-engine/core';
import { NetPlayerJoined, connectWebSocket, createNetClient } from '@vibe-engine/net';
import { startGameServer } from '@vibe-engine/net/node';

const controls = defineInput({ move: { type: 'axis' } });
const Dot = defineComponent('NetDot', { owner: t.string(), x: t.number() });
const scene = defineScene({
  systems: [defineSystem('dot.move', { query: [Dot], update({ entities, inputOf }) { for (const e of entities) e.write(Dot).x += inputOf(e.read(Dot).owner).axis('move'); } })],
  listeners: [defineListener('dot.join', (on) => on(NetPlayerJoined, ({ player }, { world }) => world.spawn(`dot-${player}`, [Dot({ owner: player })])))],
  setup() {},
});
const newWorld = async () => { const w = new World({ input: controls, scenes: { s: scene } }); await w.start('s'); return w; };
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

test('websocket: two real clients join a Node server, move, and see each other', async () => {
  const server = await startGameServer(await newWorld(), { version: '1' });
  try {
    const url = `ws://127.0.0.1:${server.port}`;
    const clients = await Promise.all([1, 2].map(async () => {
      const world = await newWorld();
      return { world, client: createNetClient(world, await connectWebSocket(url), { version: '1' }) };
    }));
    const timer = setInterval(() => { for (const c of clients) c.client.tick(); }, 1000 / 60);
    await wait(400);
    clients[0]!.client.input.set('move', 1);
    await wait(500);
    clients[0]!.client.input.set('move', 0);
    await wait(400);
    clearInterval(timer);
    assert.deepEqual(server.net.players.sort(), ['p1', 'p2']);
    assert.equal(clients[0]!.world.localPlayer, 'p1');
    assert.ok(server.world.entity('dot-p1').read(Dot).x > 10, 'server applied p1 input');
    const remote = clients[1]!.world.entity('dot-p1').read(Dot).x;
    assert.ok(Math.abs(remote - server.world.entity('dot-p1').read(Dot).x) < 1, `p2 sees p1 where the server has it (${remote})`);
  } finally {
    await server.close();
  }
});

test('websocket: a clear error when nothing is listening', async () => {
  await assert.rejects(connectWebSocket('ws://127.0.0.1:1', { timeoutMs: 1000 }), /could not connect/);
});
