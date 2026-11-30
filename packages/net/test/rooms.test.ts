/** Salas e lobby (#46): várias salas num processo, regras por sala, lobby por eventos. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { World, createEventFeed, defineComponent, defineInput, defineListener, defineScene, defineSystem, t, type EventRecord } from '@vibe-engine/core';
import { NetFailed, NetJoinRoom, NetJoined, NetListRooms, NetPlayerJoined, NetRoomsListed, createClock, createLoopback, createRoomClient, createRoomHub, defineRoom, type RoomParams } from '@vibe-engine/net';

const controls = defineInput({ move: { type: 'axis' } });
const Match = defineComponent('RoomMatch', { killLimit: t.int(), name: t.string() });
const Dude = defineComponent('RoomDude', { owner: t.string(), x: t.number() });

const arena = defineScene({
  systems: [defineSystem('room-test.move', { query: [Dude], update({ entities, inputOf }) { for (const e of entities) e.write(Dude).x += inputOf(e.read(Dude).owner).axis('move'); } })],
  listeners: [defineListener('room-test.join', (on) => on(NetPlayerJoined, ({ player }, { world }) => world.spawn(`dude-${player}`, [Dude({ owner: player })])))],
  setup({ spawn, params }) {
    const p = params as RoomParams<{ killLimit: number }>;
    spawn('match', [Match({ killLimit: p.rules.killLimit, name: p.room.name })]);
  },
});
const lobby = defineScene({ systems: [], setup() {} });
const Arena = defineRoom('arena', { scene: 'arena', maxPlayers: 2, rules: { killLimit: t.int({ default: 10, min: 1, max: 50 }) } });

const newWorld = () => new World({ seed: 1, input: controls, scenes: { arena, lobby } });

async function setup() {
  const clock = createClock();
  const hub = createRoomHub({ rooms: [Arena], version: 'v1', emptyTicks: 30, createWorld: async (def, params) => { const w = newWorld(); await w.start(def.scene, params); return w; } });
  await hub.ready();
  const clients: Array<{ world: World; rc: ReturnType<typeof createRoomClient>; seen: EventRecord[] }> = [];
  async function join(autoJoin?: { type?: string }) {
    const net = createLoopback(clock, { latencyMs: 20, seed: clients.length + 1 });
    hub.connect(net.server);
    const world = newWorld();
    await world.start('lobby');
    const rc = createRoomClient(world, net.client, { version: 'v1', ...(autoJoin ? { autoJoin } : {}) });
    const c = { world, rc, seen: [] as EventRecord[], feed: createEventFeed(), net };
    clients.push(c);
    return c;
  }
  const run = async (n: number) => {
    for (let i = 0; i < n; i++) {
      clock.advance(1000 / 60);
      hub.tick();
      for (const c of clients as any[]) { c.rc.tick(); for (const e of c.feed(c.world)) c.seen.push(e); }
      await new Promise((r) => setImmediate(r)); // deixa world.start (async) terminar
    }
  };
  const events = (c: { seen: EventRecord[] }, name: string) => c.seen.filter((e) => e.name === name).map((e) => e.payload as any);
  return { hub, join, run, events };
}

test('lobby: the game asks for the room list with an event and gets it as an event (types and rules included)', async () => {
  const s = await setup();
  const a = await s.join();
  a.world.inject(NetListRooms, {});
  await s.run(10);
  const listed = s.events(a, NetRoomsListed.id)[0];
  assert.deepEqual(listed.rooms.map((r: any) => [r.id, r.name, r.players, r.maxPlayers, r.rules.killLimit]), [['arena-1', 'arena 1', 0, 2, 10]]);
  assert.deepEqual(listed.types, [{ type: 'arena', maxPlayers: 2, rules: { killLimit: 10 } }]);
});

test('rooms: create a room with its own rules; the scene gets them in params on server and client; NetJoined tells the player id', async () => {
  const s = await setup();
  const a = await s.join();
  a.world.inject(NetJoinRoom, { create: { type: 'arena', name: 'Só faca', rules: { killLimit: 3 } } });
  await s.run(20);
  assert.equal(a.rc.phase, 'room');
  const joined = s.events(a, NetJoined.id)[0];
  assert.equal(joined.room.name, 'Só faca');
  assert.equal(joined.player, 'p1');
  const server = s.hub.world(joined.room.id)!;
  assert.equal(server.entity('match').read(Match).killLimit, 3);
  assert.equal(a.world.entity('match').read(Match).killLimit, 3, 'client opened the same scene with the same params');
  assert.ok(a.world.exists('dude-p1') && server.exists('dude-p1'));
  assert.ok(s.hub.rooms().some((r) => r.id === 'arena-1'), 'the fixed room is still open');
});

test('rooms: quick join fills a room, then opens a new one; rooms are isolated; full and invalid requests fail with a reason', async () => {
  const s = await setup();
  const [a, b, c] = [await s.join({ type: 'arena' }), await s.join({ type: 'arena' }), await s.join({ type: 'arena' })];
  await s.run(25);
  const room = (x: typeof a) => s.events(x, NetJoined.id)[0]?.room.id;
  assert.equal(room(a), 'arena-1');
  assert.equal(room(b), 'arena-1');
  assert.equal(room(c), 'arena-2', 'arena-1 is full (2 players)');
  assert.equal(c.world.exists('dude-p1') && c.world.entity('dude-p1').read(Dude).owner, 'p1', 'own room numbering');
  assert.equal(s.hub.world('arena-2')!.query(Dude).length, 1, 'the third player is alone in arena-2');

  const d = await s.join();
  d.world.inject(NetJoinRoom, { room: 'arena-1' });
  await s.run(5);
  assert.equal(s.events(d, NetFailed.id)[0]?.code, 'room-full');
  d.world.inject(NetJoinRoom, { create: { type: 'arena', rules: { killLimit: 999 } } });
  await s.run(5);
  assert.equal(s.events(d, NetFailed.id)[1]?.code, 'rules-invalid');
  assert.match(s.events(d, NetFailed.id)[1]?.message, /killLimit/);
});

test('rooms: an empty extra room closes; the fixed one stays', async () => {
  const s = await setup();
  const a = await s.join();
  a.world.inject(NetJoinRoom, { create: { type: 'arena' } });
  await s.run(15);
  assert.equal(s.hub.rooms().length, 2);
  (a as any).net.client.close();
  await s.run(60);
  assert.deepEqual(s.hub.rooms().map((r) => r.id), ['arena-1']);
});
