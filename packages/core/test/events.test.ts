import { test } from 'node:test';
import assert from 'node:assert/strict';
import { World, defineComponent, defineEvent, defineListener, defineSystem, t } from '@vibe-engine/core';

const Position = defineComponent('Position', { x: t.number() });
const Coin = defineComponent('Coin', { value: t.int({ default: 1 }) });
const Score = defineComponent('Score', { total: t.int() });

const CoinCollected = defineEvent<{ coin: string; value: number }>('coin.collected');
const ComboReached = defineEvent<{ total: number }>('score.combo');

// Rule: "player x passed the coin" → collect. Emits the event and despawns.
const Pickups = defineSystem('gameplay.pickups', {
  stage: 'postPhysics',
  query: [Coin, Position],
  update({ world, entities, emit }) {
    const px = world.entity('player').read(Position).x;
    for (const e of entities) {
      if (e.read(Position).x > px) continue;
      emit(CoinCollected, { coin: e.id, value: e.read(Coin).value });
      world.despawn(e.id);
    }
  },
});

const Walk = defineSystem('player.walk', { query: [Position, Score], update: ({ entities }) => { for (const e of entities) e.write(Position).x += 1; } });

function level(listeners: ReturnType<typeof defineListener>[] = []) {
  const w = new World({ seed: 3 });
  w.addSystems([Walk, Pickups]);
  w.addListeners(listeners);
  w.spawn('player', [Position({ x: 0 }), Score()]);
  for (const [i, x] of [2, 4, 5].entries()) w.spawn(`coin-${i + 1}`, [Position({ x }), Coin({ value: i + 1 })]);
  return w;
}

test('listeners run at the end of the emitting stage, before despawn, in list order then on() order', () => {
  const log: string[] = [];
  const Sfx = defineListener('audio.sfx', (on) => {
    on(CoinCollected, ({ coin }) => log.push(`sfx:${coin}`));
  });
  const Burst = defineListener('fx.coin-burst', (on) => {
    on(CoinCollected, ({ coin }, { world }) => {
      // Despawn is applied after listeners, so the coin is still readable here.
      const at = world.entity(coin).read(Position).x;
      world.spawn(`burst:${coin}`, [Position({ x: at })]);
      log.push(`burst:${coin}`);
    });
  });
  const w = level([Sfx, Burst]);
  w.step(2);
  assert.deepEqual(log, ['sfx:coin-1', 'burst:coin-1']);
  assert.equal(w.exists('coin-1'), false);
  assert.equal(w.entity('burst:coin-1').read(Position).x, 2);
});

test('events.read returns payloads since the system last ran, without loss or duplicates', () => {
  const totals: number[] = [];
  const Scoring = defineSystem('gameplay.scoring', {
    stage: 'update',
    reads: [CoinCollected],
    update({ world, events }) {
      const s = world.entity('player').write(Score);
      for (const c of events.read(CoinCollected)) s.total += c.value;
      totals.push(s.total);
    },
  });
  // A system that runs every 3 ticks still sees every event since its last run.
  const Slow = defineSystem('gameplay.slow-count', { stage: 'update', every: { ticks: 3 }, reads: [CoinCollected], update: ({ events }) => { slow.push(events.read(CoinCollected).map((c) => c.coin)); } });
  const slow: string[][] = [];
  const w = level();
  w.addSystems([Scoring, Slow]);
  w.step(6);
  assert.deepEqual(totals, [0, 1, 1, 3, 6, 6]);
  assert.deepEqual(slow, [['coin-1'], ['coin-2', 'coin-3']]);
});

test('reading an undeclared event is an error', () => {
  const w = level();
  w.addSystems([defineSystem('test.sneaky', { stage: 'update', update: ({ events }) => { events.read(CoinCollected); } })]);
  assert.throws(() => w.step(1), /reads 'coin\.collected' without declaring it/);
});

test('listeners can emit; the chain is handled in the same pass and loops are stopped', () => {
  const heard: number[] = [];
  const Combo = defineListener('score.combo-check', (on) => {
    on(CoinCollected, ({ value }, { emit }) => { if (value >= 2) emit(ComboReached, { total: value }); });
    on(ComboReached, ({ total }) => heard.push(total));
  });
  const w = level([Combo]);
  w.step(5);
  assert.deepEqual(heard, [2, 3]);

  const Ping = defineEvent<{ n: number }>('test.ping');
  const Loop = defineListener('test.loop', (on) => on(Ping, ({ n }, { emit }) => emit(Ping, { n: n + 1 })));
  const w2 = new World();
  w2.addListeners([Loop]);
  w2.addSystems([defineSystem('test.start', { update: ({ emit }) => emit(Ping, { n: 0 }) })]);
  assert.throws(() => w2.step(1), /event chain deeper than 8 \(loop\?\): test\.ping → test\.ping/);
});

test('observe shows each event with frame, emitter and who heard it', () => {
  const Sfx = defineListener('audio.sfx', (on) => on(CoinCollected, () => {}));
  const w = level([Sfx]);
  w.step(3);
  assert.deepEqual(w.observe({ sinceFrame: 1 }).events, [
    { frame: 1, name: 'coin.collected', payload: { coin: 'coin-1', value: 1 }, by: 'gameplay.pickups', heardBy: ['audio.sfx'] },
  ]);
  assert.equal(w.observe().events.length, 1);
});

test('same seed and inputs give the same event sequence and the same state hash', () => {
  const run = () => {
    const w = level([defineListener('audio.sfx', (on) => on(CoinCollected, () => {}))]);
    w.step(10);
    return { events: w.observe().events, hash: w.hash() };
  };
  assert.deepEqual(run(), run());
});

test('payloads must be JSON; listener errors name listener, event, stage and tick', () => {
  const Bad = defineEvent<{ at: unknown }>('test.bad');
  const w = new World();
  w.addSystems([defineSystem('test.emit-map', { update: ({ emit }) => emit(Bad, { at: new Map() }) })]);
  assert.throws(() => w.step(1), /test\.bad payload\.at: expected plain object, got Map/);

  const Boom = defineListener('fx.boom', (on) => on(CoinCollected, () => { throw new Error('kaboom'); }));
  const w2 = level([Boom]);
  assert.throws(() => w2.step(2), /listener 'fx\.boom' on 'coin\.collected' \(postPhysics, tick 1\) failed: kaboom/);
});

test('old events leave the log after the retention window, unless a system has not read them yet', () => {
  const w = new World({ eventRetentionTicks: 2 });
  const Tick = defineEvent<{ n: number }>('test.tick');
  w.addSystems([defineSystem('test.emitter', { update: ({ emit, time }) => emit(Tick, { n: time.tick }) })]);
  w.step(10);
  assert.deepEqual(w.observe().events.map((e) => e.frame), [8, 9]);

  // A slow reader keeps its unread events alive past the window.
  const seen: number[] = [];
  const w3 = new World({ eventRetentionTicks: 2 });
  w3.addSystems([
    defineSystem('test.emitter', { update: ({ emit, time }) => emit(Tick, { n: time.tick }) }),
    defineSystem('test.slow', { stage: 'update', every: { ticks: 10 }, reads: [Tick], update: ({ events }) => { seen.push(...events.read(Tick).map((e) => e.n)); } }),
  ]);
  w3.step(10);
  assert.deepEqual(seen, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
  assert.throws(() => defineEvent('NotKebab'), /domain\.name/);
  assert.throws(() => defineListener('x.y', (on) => on(Tick, async () => {})), /must be synchronous/);
});
