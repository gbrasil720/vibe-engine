import { test } from 'node:test';
import assert from 'node:assert/strict';
import { World, defineComponent, defineSystem, t } from '@vibe-engine/core';

const Position = defineComponent('Position', { x: t.number() });
const Patrol = defineComponent('Patrol', {
  fromX: t.number(),
  toX: t.number(),
  speed: t.number({ default: 60 }),
  direction: t.enum([-1, 1], { default: 1 }),
});
const Health = defineComponent('Health', { current: t.int({ default: 3, min: 0 }) });

const PatrolSystem = defineSystem('enemy.patrol', {
  query: [Patrol, Position],
  update({ entities, time }) {
    for (const e of entities) {
      const p = e.write(Patrol);
      const pos = e.write(Position);
      if (pos.x <= p.fromX) p.direction = 1;
      if (pos.x >= p.toX) p.direction = -1;
      pos.x += p.direction * p.speed * time.dt;
    }
  },
});

function arena(seed = 1) {
  const w = new World({ tickRate: 60, seed });
  w.addSystems([PatrolSystem]);
  w.spawn('slime-1', [Position({ x: 0 }), Patrol({ fromX: 0, toX: 10 })]);
  w.spawn('slime-2', [Position({ x: 50 }), Patrol({ fromX: 40, toX: 60, speed: 30 })]);
  w.spawn('player', [Position({ x: 5 }), Health()]);
  return w;
}

test('a system runs once per tick over every entity matching its query, in spawn order', () => {
  const seen: string[][] = [];
  const w = arena();
  w.addSystems([defineSystem('test.spy', { query: [Patrol], update: ({ entities }) => { seen.push(entities.map((e) => e.id)); } })]);
  w.step(3);
  assert.deepEqual(seen, [['slime-1', 'slime-2'], ['slime-1', 'slime-2'], ['slime-1', 'slime-2']]);
  assert.ok(w.entity('slime-1').read(Position).x > 0);
  assert.equal(w.entity('player').read(Position).x, 5); // sem Patrol: não entra
});

test('world only advances through step', () => {
  const w = arena();
  assert.equal(w.frame, 0);
  assert.equal(w.step(60), 60);
  assert.equal(w.observe().simTimeMs, 1000);
  assert.throws(() => w.step(-1), RangeError);
});

test('same seed and same steps give the same hash; observe is detached', () => {
  const a = arena();
  const b = arena();
  a.step(600);
  b.step(600);
  assert.equal(a.hash(), b.hash());
  const o = a.observe();
  (o.entities['slime-1']!.Position as { x: number }).x = 999;
  assert.notEqual(a.entity('slime-1').read(Position).x, 999);
});

test('stages run in order; after/before reorder within a stage; cycles are errors', () => {
  const log: string[] = [];
  const sys = (id: string, stage: 'fixedUpdate' | 'postPhysics' | 'update', extra = {}) =>
    defineSystem(id, { stage, ...extra, update: () => { log.push(id); } });
  const w = new World();
  w.addSystems([sys('a.update', 'update'), sys('a.post', 'postPhysics'), sys('a.second', 'fixedUpdate', { after: ['a.first'] }), sys('a.first', 'fixedUpdate')]);
  w.step(1);
  assert.deepEqual(log, ['a.first', 'a.second', 'a.post', 'a.update']);
  assert.deepEqual(w.getSchedule().fixedUpdate, ['a.first', 'a.second']);

  const w2 = new World();
  assert.throws(() => w2.addSystems([sys('c.one', 'fixedUpdate', { after: ['c.two'] }), sys('c.two', 'fixedUpdate', { after: ['c.one'] })]), /cycle in fixedUpdate/);
  assert.throws(() => w2.addSystems([sys('c.typo', 'fixedUpdate', { after: ['c.nope'] })]), /after\/before 'c\.nope'/);
  assert.throws(() => w2.addSystems([sys('c.dup', 'update'), sys('c.dup', 'update')]), /registered twice/);
});

test('spawn and despawn inside a stage apply at the end of that stage', () => {
  const w = new World();
  const observed: Record<string, boolean> = {};
  w.spawn('coin', [Position()]);
  w.addSystems([
    defineSystem('test.collect', { stage: 'postPhysics', update: ({ world }) => {
      world.despawn('coin');
      world.spawn('burst', [Position({ x: 1 })]);
      observed.coinSameStage = world.exists('coin');
      observed.burstSameStage = world.exists('burst');
    } }),
    defineSystem('test.later', { stage: 'update', update: ({ world }) => {
      observed.coinNextStage = world.exists('coin');
      observed.burstNextStage = world.exists('burst');
    } }),
  ]);
  w.step(1);
  assert.deepEqual(observed, { coinSameStage: true, burstSameStage: false, coinNextStage: false, burstNextStage: true });
});

test('add and remove are deferred too; children go with their parent', () => {
  const w = new World();
  w.spawn('player', [Position()]);
  w.entity('player').spawnChild('camera', [Position({ x: 2 })]);
  assert.equal(w.entity('player').child('camera').read(Position).x, 2);
  w.addSystems([defineSystem('test.hurt', { update: ({ world }) => {
    const p = world.entity('player');
    if (!p.has(Health)) p.add(Health({ current: 1 }));
  } })]);
  w.step(1);
  assert.equal(w.entity('player').read(Health).current, 1);
  w.despawn('player');
  assert.equal(w.exists('player/camera'), false);
  assert.throws(() => w.spawn('ghost/arm', []), /parent 'ghost' does not exist/);
});

test('invalid writes are caught right after the system, naming system, entity and field', () => {
  const w = new World();
  w.spawn('player', [Health()]);
  w.addSystems([defineSystem('combat.damage', { query: [Health], update: ({ entities }) => { for (const e of entities) e.write(Health).current = -1; } })]);
  assert.throws(() => w.step(1), /system 'combat\.damage' wrote invalid Health on 'player': Health\.current: expected >= 0, got -1/);
});

test('errors inside a system name the system, stage and tick', () => {
  const w = new World();
  w.addSystems([defineSystem('test.boom', { stage: 'update', update: ({ world }) => { world.entity('nope'); } })]);
  assert.throws(() => w.step(1), /system 'test\.boom' \(update, tick 0\) failed: entity 'nope' does not exist/);
});

test('every runs on schedule and sinceLastRun reports elapsed seconds', () => {
  const runs: Array<[number, number]> = [];
  const w = new World({ tickRate: 10 });
  w.addSystems([defineSystem('save.auto', { stage: 'update', every: { seconds: 1 }, update: ({ time }) => { runs.push([time.tick, time.sinceLastRun]); } })]);
  w.step(30);
  assert.deepEqual(runs, [[9, 1], [19, 1], [29, 1]]);
});

test('pause freezes fixedUpdate and postPhysics but update keeps running', () => {
  const log: string[] = [];
  const w = new World();
  w.addSystems([
    defineSystem('test.sim', { update: () => { log.push('sim'); } }),
    defineSystem('test.post', { stage: 'postPhysics', update: () => { log.push('post'); } }),
    defineSystem('test.menu', { stage: 'update', update: () => { log.push('menu'); } }),
  ]);
  w.pause();
  w.step(1);
  w.resume();
  w.step(1);
  assert.deepEqual(log, ['menu', 'sim', 'post', 'menu']);
});

test('random is deterministic per seed, system and tick', () => {
  const rolls = (seed: number) => {
    const out: number[] = [];
    const w = new World({ seed });
    w.addSystems([defineSystem('loot.roll', { update: ({ random }) => { out.push(random.int(1, 6)); } })]);
    w.step(20);
    return out;
  };
  assert.deepEqual(rolls(7), rolls(7));
  assert.notDeepEqual(rolls(7), rolls(8));
  assert.ok(rolls(7).every((n) => n >= 1 && n <= 6));
});

test('hidden is part of the state; ids and definitions are validated', () => {
  const w = new World();
  w.spawn('menu', [], { hidden: true });
  assert.equal(w.entity('menu').visible, false);
  assert.deepEqual(w.observe().hidden, ['menu']);
  w.entity('menu').show();
  assert.deepEqual(w.observe().hidden, []);
  assert.throws(() => w.spawn('menu', []), /already exists/);
  assert.throws(() => w.spawn('bad id', []), /without spaces/);
  assert.throws(() => w.spawn('x', [Position(), Position()]), /Position given twice/);
  assert.throws(() => defineSystem('Bad', { update() {} }), /domain\.name/);
  assert.throws(() => defineSystem('a.b', { update: async () => {} }), /must be synchronous/);
});

test('an exception poisons the world: later steps fail, observe still works, starting a scene clears it', async () => {
  const { defineScene } = await import('@vibe-engine/core');
  let explode = true;
  const w = new World({ scenes: { arena: defineScene({ systems: [defineSystem('test.flaky', { update: ({ time }) => { if (explode && time.tick === 1) throw new Error('boom'); } })] }) } });
  await w.start('arena');
  w.step(1);
  assert.throws(() => w.step(1), /system 'test\.flaky' \(fixedUpdate, tick 1\) failed: boom/);
  assert.match(w.poisoned?.message ?? '', /boom/);
  assert.throws(() => w.step(1), /world-poisoned: an error at tick 1 .* Cause: .*boom/);
  assert.equal(w.observe().frame, 1);
  explode = false;
  await w.start('arena');
  assert.equal(w.poisoned, null);
  w.step(3);
});

test('hitStop freezes fixedUpdate and postPhysics for N ticks (update keeps running); replay-safe', async () => {
  const { defineSystem, World: W, defineComponent: dc, t: tt } = await import('@vibe-engine/core');
  const Counter = dc('HitStopCounter', { fixed: tt.int(), late: tt.int(), ui: tt.int() });
  const run = () => {
    const w = new W();
    w.addSystems([
      defineSystem('test.fixed', { query: [Counter], update: ({ entities, time, hitStop }) => { for (const e of entities) { e.write(Counter).fixed++; if (time.tick === 2) hitStop(3); } } }),
      defineSystem('test.late', { stage: 'postPhysics', query: [Counter], update: ({ entities }) => { for (const e of entities) e.write(Counter).late++; } }),
      defineSystem('test.ui', { stage: 'update', query: [Counter], update: ({ entities }) => { for (const e of entities) e.write(Counter).ui++; } }),
    ]);
    w.spawn('c', [Counter()]);
    w.step(4);
    const during = w.hitStopLeft;
    w.step(6);
    return { w, during };
  };
  const { w, during } = run();
  assert.ok(during > 0, 'still frozen at tick 4');
  assert.deepEqual(w.entity('c').read(Counter), { fixed: 7, late: 7, ui: 10 }, 'ticks 3, 4, 5 frozen');
  assert.equal(run().w.hash(), w.hash());
  assert.throws(() => { const x = new W(); x.addSystems([defineSystem('test.bad', { update: ({ hitStop }) => hitStop(-1) })]); x.step(1); }, /hitStop\(-1\)/);
});
