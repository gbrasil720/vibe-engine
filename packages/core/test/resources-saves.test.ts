import { test } from 'node:test';
import assert from 'node:assert/strict';
import { World, defineResource, defineSave, defineScene, defineSystem, memorySaveStore, t } from '@vibe-engine/core';

const Economy = defineResource('Economy', {
  create: (p: { gold: number } | undefined) => ({ gold: p?.gold ?? 0, history: [] as number[] }),
  ops: {
    earn: (s, amount: number) => { s.gold += amount; s.history.push(amount); },
    spend: (s, amount: number) => { if (amount > s.gold) throw new Error(`not enough gold (${s.gold} < ${amount})`); s.gold -= amount; s.history.push(-amount); },
  },
  inspect: (s) => ({ gold: s.gold, moves: s.history.length }),
});

test('resources: created per scene, read freely, changed only by ops; ops are traced; inspect shows in observe and hash', async () => {
  const w = new World({
    scenes: {
      shop: defineScene({
        systems: [defineSystem('test.trade', { update: ({ resource, time }) => { const eco = resource(Economy); if (time.tick === 0) eco.ops.earn(10); if (time.tick === 1) eco.ops.spend(4); } })],
        setup: ({ resource }) => { resource(Economy, { gold: 5 }); },
      }),
      other: defineScene({}),
    },
  });
  await w.start('shop');
  const h0 = w.hash();
  w.step(2);
  const obs = w.observe({ entityIds: [] });
  assert.deepEqual(obs.resources, { Economy: { gold: 11, moves: 2 } });
  assert.deepEqual(obs.events.filter((e) => e.name === 'resource.op').map((e) => [e.by, e.payload]), [
    ['test.trade', { resource: 'Economy', op: 'earn', args: [10] }],
    ['test.trade', { resource: 'Economy', op: 'spend', args: [4] }],
  ]);
  assert.notEqual(w.hash(), h0, 'resource state is in the hash');
  assert.equal(w.resource(Economy).gold, 11, 'reading is free');
  assert.throws(() => { (w.resource(Economy) as { gold: number }).gold = 999; }, /resources change only through ops/);
  assert.throws(() => w.resource(Economy).ops.spend(100), /not enough gold/);
  await w.start('other');
  assert.deepEqual(w.observe().resources, {}, 'scene change drops resources');
  assert.throws(() => defineResource('economy', { create: () => ({}), ops: {}, inspect: () => null }), /PascalCase/);
});

const ProgressV1 = defineSave('progress', { version: 1, schema: { levelsDone: t.int(), coins: t.int() } });
const Progress = defineSave('progress', {
  version: 2,
  schema: { unlocked: t.array(t.string(), { default: ['level-1'] }), bestCoins: t.int(), totalCoins: t.int() },
  migrations: { 2: (v1: { levelsDone: number; coins: number }) => ({ unlocked: Array.from({ length: v1.levelsDone + 1 }, (_, i) => `level-${i + 1}`), bestCoins: 0, totalCoins: v1.coins }) },
});

test('saves: sync load/save/update/exists/list/reset by slot; writes reach the store after the tick and are traced', () => {
  const store = memorySaveStore();
  const w = new World({ saves: store });
  assert.equal(w.saves.exists(Progress), false);
  assert.deepEqual(w.saves.load(Progress), { unlocked: ['level-1'], bestCoins: 0, totalCoins: 0 }, 'defaults');
  w.addSystems([defineSystem('test.autosave', { update: ({ saves, time }) => { if (time.tick === 0) saves.update(Progress, 'auto', (p) => { p.totalCoins += 3; }); } })]);
  w.step(1);
  assert.deepEqual(JSON.parse(store.read('progress/auto')!), { version: 2, data: { unlocked: ['level-1'], bestCoins: 0, totalCoins: 3 } });
  assert.equal(w.observe({ entityIds: [] }).events.filter((e) => e.name === 'save.written').length, 1);
  w.saves.save(Progress, 'slot-1', { unlocked: ['level-1', 'level-2'], bestCoins: 9, totalCoins: 9 });
  assert.deepEqual(w.saves.list(Progress), ['auto', 'slot-1']);
  w.saves.reset(Progress, 'slot-1');
  assert.deepEqual(w.saves.list(Progress), ['auto']);
  assert.throws(() => w.saves.save(Progress, 'auto', { unlocked: 'x' } as never), /saves.save\('progress'\): progress.unlocked: expected array/);
  assert.throws(() => w.saves.load(Progress, 'Slot 1'), /kebab-case/);
});

test('saves: v1 data migrates to v2 on load; corrupted saves give defaults and a save.corrupted diagnostic (no crash)', () => {
  const store = memorySaveStore();
  new World({ saves: store }).saves.save(ProgressV1, 'auto', { levelsDone: 2, coins: 40 });
  const w = new World({ saves: store });
  assert.deepEqual(w.saves.load(Progress, 'auto'), { unlocked: ['level-1', 'level-2', 'level-3'], bestCoins: 0, totalCoins: 40 });

  store.write('progress/broken', '{ not json');
  store.write('progress/future', JSON.stringify({ version: 9, data: {} }));
  assert.deepEqual(w.saves.load(Progress, 'broken'), { unlocked: ['level-1'], bestCoins: 0, totalCoins: 0 });
  w.saves.load(Progress, 'future');
  w.step(1);
  const problems = w.observe({ entityIds: [] }).events.filter((e) => e.name === 'save.corrupted').map((e) => e.payload as { slot: string; problem: string });
  assert.deepEqual(problems.map((p) => p.slot), ['broken', 'future']);
  assert.match(problems[1]!.problem, /version 9 is newer than this game \(2\)/);
  assert.throws(() => defineSave('progress', { version: 2, schema: {} }), /needs migrations: \{ 2:/);
});
