/** Testes headless do PvP: 1 servidor + 2 clientes em rede emulada (100 ms de RTT), sem browser. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { openScene } from '@vibe-engine/cli';
import type { World } from '@vibe-engine/core';
import { Transform2D, RigidBody2D } from '@vibe-engine/2d';
import { NetPlayerJoined, createClock, createLoopback, createNetClient, createNetServer, type NetClient } from '@vibe-engine/net';
import { Fighter } from '../src/components/fighter.component.ts';

const root = fileURLToPath(new URL('..', import.meta.url));

async function match() {
  const clock = createClock();
  const sw = await openScene(root);
  const server = createNetServer(sw);
  const clients: Array<{ world: World; client: NetClient }> = [];
  for (const seed of [1, 2]) {
    const net = createLoopback(clock, { latencyMs: 50, jitterMs: 8, seed });
    server.connect(net.server);
    const world = await openScene(root);
    clients.push({ world, client: createNetClient(world, net.client) });
  }
  const run = (ticks: number) => { for (let i = 0; i < ticks; i++) { clock.advance(1000 / 60); server.tick(); for (const c of clients) c.client.tick(); } };
  return { sw, server, clients, run, a: clients[0]!, b: clients[1]! };
}

const fighter = (w: World, p: string) => w.entity(`fighter-${p}`).read(Fighter);

test('two players join: different spawn points and colors; each client follows its own fighter', async () => {
  const m = await match();
  m.run(60);
  const p1 = m.sw.entity('fighter-p1').read(Transform2D);
  const p2 = m.sw.entity('fighter-p2').read(Transform2D);
  assert.notDeepEqual([p1.x, p1.y], [p2.x, p2.y]);
  assert.equal(fighter(m.sw, 'p1').color, 'green');
  assert.equal(fighter(m.sw, 'p2').color, 'blue');
  assert.equal((m.a.world.observe({ entityIds: ['camera'] }).entities.camera!.Camera2D as { follow: string }).follow, 'fighter-p1');
  assert.equal((m.b.world.observe({ entityIds: ['camera'] }).entities.camera!.Camera2D as { follow: string }).follow, 'fighter-p2');
  assert.match((m.b.world.observe({ entityIds: ['hud/hp'] }).entities['hud/hp']!.UiText as { text: string }).text, /vida ■■■■■/);
});

test('shooting: p1 hits p2 on the server (damage, knockback), kills it, scores, and p2 respawns with a shield', async () => {
  const m = await match();
  m.run(120); // escudo de nascimento acaba
  // Lado a lado no chão do meio (servidor é a autoridade: o teste arruma a cena lá).
  const place = (p: string, x: number) => { const t = m.sw.entity(`fighter-${p}`).write(Transform2D); t.x = x; t.y = 12 * 18 + 6; m.sw.entity(`fighter-${p}`).write(RigidBody2D).velocity = { x: 0, y: 0 }; };
  place('p1', 360);
  place('p2', 420);
  m.run(30);
  m.a.client.input.set('aim', [1, 0]);
  m.a.client.input.set('fire', true);
  m.run(40);
  assert.ok(fighter(m.sw, 'p2').hp < 5, `p2 took damage (hp ${fighter(m.sw, 'p2').hp})`);
  for (let i = 0; i < 20 && fighter(m.sw, 'p2').deaths === 0; i++) { place('p2', m.sw.entity('fighter-p1').read(Transform2D).x + 60); m.run(15); }
  m.a.client.input.set('fire', false);
  assert.equal(fighter(m.sw, 'p2').deaths, 1);
  assert.equal(fighter(m.sw, 'p1').kills, 1);
  assert.ok(fighter(m.sw, 'p2').respawn > 0, 'dead for a while');
  m.run(130);
  assert.equal(fighter(m.sw, 'p2').respawn, 0);
  assert.equal(fighter(m.sw, 'p2').hp, 5);
  assert.ok(fighter(m.sw, 'p2').invulnerable > 0, 'spawn shield');
  m.run(30);
  assert.equal(fighter(m.b.world, 'p1').kills, 1, 'p2 sees the score from the server');
});

test('a client cannot give itself kills: the server state wins', async () => {
  const m = await match();
  m.run(30);
  m.a.world.entity('fighter-p1').write(Fighter).kills = 50;
  m.run(10);
  assert.equal(fighter(m.sw, 'p1').kills, 0);
  assert.equal(fighter(m.a.world, 'p1').kills, 0);
});

test('physics regression: falling while pressed against a wall lands on the floor without sinking in (no jitter)', async () => {
  // Antes da distância de contato prevista, afundava ~7 px no chão e voltava aos poucos: no multiplayer, virava tremedeira.
  const w = await openScene(root);
  w.inject(NetPlayerJoined, { player: 'p1' });
  w.step(40);
  const t = w.entity('fighter-p1').write(Transform2D);
  t.x = 41 * 18 - 9; // encostado na parede da direita
  t.y = 3 * 18;
  w.input.set('move', 1, 'p1');
  let deepest = 0;
  for (let i = 0; i < 60; i++) { w.step(1); deepest = Math.max(deepest, w.entity('fighter-p1').read(Transform2D).y); }
  const rest = 13 * 18 - 12; // topo do chão menos meia altura do colisor (com offset)
  assert.ok(deepest < rest + 0.5, `sank to ${deepest.toFixed(2)}, rests at ${rest}`);
  assert.ok(Math.abs(w.entity('fighter-p1').read(Transform2D).y - rest) < 0.1);
});
