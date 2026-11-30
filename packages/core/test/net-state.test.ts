/** Estado de rede (#46): netState/restoreNetState e eventos injetados. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { World, defineComponent, defineEvent, defineInput, defineScene, defineSystem, defineListener, t } from '@vibe-engine/core';

const controls = defineInput({ move: { type: 'axis' }, jump: { type: 'button' } });
const Body = defineComponent('NetBody', { owner: t.string(), x: t.number(), jumps: t.int() });
const Joined = defineEvent<{ player: string }>('net-test.joined');

const scene = defineScene({
  systems: [
    defineSystem('net-test.move', {
      query: [Body],
      update({ entities, inputOf }) {
        for (const e of entities) {
          const b = e.write(Body);
          const input = inputOf(b.owner);
          b.x += input.axis('move') * 2;
          if (input.pressed('jump')) b.jumps++;
        }
      },
    }),
  ],
  listeners: [defineListener('net-test.spawn', (on) => on(Joined, ({ player }, { world }) => world.spawn(`player-${player}`, [Body({ owner: player })])))],
  setup() {},
});

const make = async () => {
  const w = new World({ seed: 7, input: controls, scenes: { arena: scene } });
  await w.start('arena');
  return w;
};

test('inject: an outside event (player joined) is emitted at the start of the next tick and handled by a listener', async () => {
  const w = await make();
  w.inject(Joined, { player: 'p1' });
  assert.equal(w.exists('player-p1'), false);
  w.step(1);
  assert.equal(w.exists('player-p1'), true);
  assert.throws(() => w.inject(Joined, { player: new Date() as never }), /payload/);
});

test('restoreNetState: a second world restored from a snapshot continues with the same hash, edges included', async () => {
  const a = await make();
  a.inject(Joined, { player: 'p1' });
  a.inject(Joined, { player: 'p2' });
  a.input.set('move', 1, 'p1');
  a.step(5);
  a.input.set('jump', true, 'p2'); // borda: o tick restaurado precisa lembrar da amostra anterior
  a.step(1);
  const snap = JSON.parse(JSON.stringify(a.netState())); // passa pelo fio
  const b = await make();
  b.restoreNetState(snap);
  assert.equal(b.hash(), a.hash());
  for (const w of [a, b]) { w.input.set('move', -1, 'p2'); w.step(10); }
  assert.equal(b.hash(), a.hash());
  assert.equal(b.entity('player-p2').read(Body).jumps, 1);
  assert.equal(b.entity('player-p1').read(Body).x, 32, 'p1 kept its last input ; live = last sample');
});

test('restoreNetState: rewinding the same world and re-simulating gives the same result (reconciliation)', async () => {
  const w = await make();
  w.inject(Joined, { player: 'p1' });
  w.step(3);
  const snap = w.netState();
  w.input.set('move', 1, 'p1');
  w.step(4);
  const ahead = w.hash();
  w.restoreNetState(snap, { keepLiveInput: ['p1'] });
  assert.equal(w.frame, 3);
  w.step(4);
  assert.equal(w.hash(), ahead);
  assert.throws(() => w.restoreNetState({ ...snap, scene: 'other' }), /scene 'other'/);
  assert.throws(() => w.restoreNetState({ ...snap, entities: [['x', { hidden: false, scope: null, components: { Nope: {} } }]] }), /does not define/);
});
