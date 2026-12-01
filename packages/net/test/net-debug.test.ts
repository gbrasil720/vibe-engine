/** Painel de rede (F3): ping, travadas e inputs atrasados; e o adiantamento que não oscila com jitter. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { World, defineComponent, defineInput, defineListener, defineScene, defineSystem, t } from '@vibe-engine/core';
import { NetPlayerJoined, createClock, createLoopback, createNetClient, createNetServer, netDebugLines, type LinkConditions } from '@vibe-engine/net';

const controls = defineInput({ move: { type: 'axis' } });
const Dot = defineComponent('DebugDot', { owner: t.string(), x: t.number() });
const scene = defineScene({
  systems: [defineSystem('dot.move', { query: [Dot], update({ entities, inputOf }) { for (const e of entities) e.write(Dot).x += inputOf(e.read(Dot).owner).axis('move'); } })],
  listeners: [defineListener('dot.join', (on) => on(NetPlayerJoined, ({ player }, { world }) => world.spawn(`dot-${player}`, [Dot({ owner: player })])))],
  setup() {},
});
const newWorld = async () => { const w = new World({ seed: 1, input: controls, scenes: { scene } }); await w.start('scene'); return w; };

async function play(conditions: LinkConditions, seconds: number) {
  const clock = createClock();
  const server = createNetServer(await newWorld());
  const net = createLoopback(clock, conditions);
  server.connect(net.server);
  const client = createNetClient(await newWorld(), net.client, { now: () => clock.now });
  for (let i = 0; i < seconds * 60; i++) { clock.advance(1000 / 60); server.tick(); client.tick(); }
  return client;
}

test('ping is measured over the connection; the debug lines show it', async () => {
  const client = await play({ latencyMs: 50, seed: 1 }, 5);
  assert.ok(Math.abs(client.stats.rtt - 100) < 20, `rtt ≈ 100 ms (got ${client.stats.rtt.toFixed(1)})`);
  assert.equal(client.stats.stalls, 0);
  const lines = netDebugLines(client.stats, client.player);
  assert.match(lines.join('\n'), /ping 1\d\d ms/);
  assert.match(lines[0]!, /p1/);
  assert.deepEqual(netDebugLines(null), ['rede: fora de uma sala']);
});

test('with internet-like jitter the client rarely changes how far ahead it runs (no 0/2-tick hitches every snapshot)', async () => {
  const client = await play({ latencyMs: 60, jitterMs: 25, seed: 3 }, 20);
  // Antes: ajustava a cada snapshot fora da faixa (~3×/s). Agora: só na entrada e quando a rede muda de verdade.
  assert.ok(client.stats.adjustments <= 6, `adjustments in 20 s: ${client.stats.adjustments}`);
  assert.ok(client.stats.lateInputs <= 30, `late inputs: ${client.stats.lateInputs}`);
});

test('after the tab sleeps (client stops ticking for 3 s) the client catches up once, without overshooting, and stays in range', async () => {
  const clock = createClock();
  const server = createNetServer(await newWorld());
  const net = createLoopback(clock, { latencyMs: 40, jitterMs: 20, seed: 7 });
  server.connect(net.server);
  const client = createNetClient(await newWorld(), net.client, { now: () => clock.now });
  const run = (ticks: number, clientTicks = true) => { for (let i = 0; i < ticks; i++) { clock.advance(1000 / 60); server.tick(); if (clientTicks) client.tick(); } };
  run(120);
  run(180, false); // aba em segundo plano: o servidor segue, o cliente para
  run(60);
  const after = client.stats.adjustments;
  let worst = 0;
  for (let i = 0; i < 300; i++) { run(1); if (i > 60) worst = Math.max(worst, client.stats.buffer); }
  assert.ok(worst <= 6, `server input queue stays small after catching up (worst ${worst} ticks; the bug left it at ~110)`);
  assert.ok(client.stats.adjustments - after <= 3, `few adjustments after recovering: ${client.stats.adjustments - after}`);
});
