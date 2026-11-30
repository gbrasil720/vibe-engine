import { test } from 'node:test';
import assert from 'node:assert/strict';
import { World, defineComponent, defineEvent, defineInput, defineSystem, t } from '@vibe-engine/core';

const controls = defineInput({
  move: { type: 'axis', keyboard: { negative: ['ArrowLeft'], positive: ['ArrowRight'] } },
  jump: { type: 'button', keyboard: ['Space'] },
  aim: { type: 'vector2' },
  pitch: { type: 'number', min: -1.5, max: 1.5 },
  debug: { type: 'button', local: true },
});

const Body = defineComponent('Body', { x: t.number(), vy: t.number(), jumps: t.int() });
const Jumped = defineEvent<{ tick: number }>('player.jumped');

const Controller = defineSystem('player.controller', {
  query: [Body],
  update({ entities, input, emit, time }) {
    for (const e of entities) {
      const b = e.write(Body);
      b.x += input.axis('move');
      if (input.pressed('jump')) { b.jumps++; emit(Jumped, { tick: time.tick }); }
    }
  },
});

function arena() {
  const w = new World({ input: controls });
  w.addSystems([Controller]);
  w.spawn('player', [Body()]);
  return w;
}

test('input is sampled once per tick; pressed fires only on the first tick a button is down', () => {
  const w = arena();
  w.input.set('move', 1);
  w.input.set('jump', true);
  w.step(3); // held for three ticks: pressed only once
  w.input.set('jump', false);
  w.step(1);
  w.input.set('jump', true);
  w.step(1);
  const b = w.entity('player').read(Body);
  assert.equal(b.x, 5);
  assert.equal(b.jumps, 2);
});

test('press() holds a button for exactly one sampled tick', () => {
  const w = arena();
  const seen: boolean[] = [];
  w.addSystems([defineSystem('test.spy', { update: ({ input }) => { seen.push(input.down('jump')); } })]);
  w.input.press('jump');
  w.step(3);
  assert.deepEqual(seen, [true, false, false]);
});

test('recorded input replays to the same state and events (injected input = keyboard)', () => {
  const live = arena();
  live.input.set('move', 1);
  live.step(10);
  live.input.press('jump');
  live.input.set('move', -0.5);
  live.input.set('debug', true); // local: never recorded
  live.step(20);
  const recording = live.input.recorded();
  assert.ok(recording.every((c) => c.action !== 'debug'));
  assert.deepEqual(recording.map((c) => [c.frame, c.action, c.value]), [[0, 'move', 1], [10, 'move', -0.5], [10, 'jump', true], [11, 'jump', false]]);

  const replay = arena();
  replay.input.schedule(recording);
  replay.step(30);
  assert.equal(replay.hash(), live.hash());
  assert.deepEqual(replay.observe().events, live.observe().events);
});

test('each player has their own input (inputOf)', () => {
  const w = new World({ input: controls });
  const seen: number[][] = [];
  w.addSystems([defineSystem('test.players', { update: ({ inputOf }) => { seen.push([inputOf('ana').axis('move'), inputOf('bia').axis('move')]); } })]);
  w.input.set('move', 1, 'ana');
  w.input.set('move', -1, 'bia');
  w.step(1);
  assert.deepEqual(seen, [[1, -1]]);
});

test('values are validated and clamped; unknown actions and wrong types are errors', () => {
  const w = arena();
  const read: Array<number | [number, number]> = [];
  w.addSystems([defineSystem('test.read', { update: ({ input }) => { read.push(input.axis('move'), input.vector('aim'), input.number('pitch')); } })]);
  w.input.set('move', 7);
  w.input.set('aim', [2, -3]);
  w.input.set('pitch', 9); // the server clamps impossible values
  w.step(1);
  assert.deepEqual(read, [1, [1, -1], 1.5]);
  assert.throws(() => w.input.set('fly', true), /unknown input action 'fly' \(known: move, jump, aim, pitch, debug\)/);
  assert.throws(() => w.input.set('jump', 1), /button: expected boolean/);
  assert.throws(() => w.input.press('move'), /only buttons/);
  w.addSystems([defineSystem('test.wrong-type', { update: ({ input }) => { input.axis('jump'); } })]);
  assert.throws(() => w.step(1), /input 'jump' is a button, not a axis/);
  assert.throws(() => defineInput({ Jump: { type: 'button' } }), /camelCase/);
  assert.throws(() => new World().input.set('jump', true), /no input map/);
});
