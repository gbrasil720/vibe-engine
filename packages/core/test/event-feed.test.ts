import { test } from 'node:test';
import assert from 'node:assert/strict';
import { World, createEventFeed, defineEvent, defineScene, defineSystem } from '@vibe-engine/core';

const Beep = defineEvent<{ n: number }>('feed-test.beep');

test('event feed: each event once; after a rewind, re-emitted events are not repeated and new past events are delivered', async () => {
  let extra = false; // simula o servidor ter visto algo a mais (fora do estado só para o teste)
  const scene = defineScene({
    systems: [defineSystem('feed-test.beeper', { update({ emit, time }) { if (time.tick % 5 === 0) emit(Beep, { n: time.tick }); if (extra && time.tick === 7) emit(Beep, { n: 777 }); } })],
    setup() {},
  });
  const w = new World({ scenes: { s: scene } });
  await w.start('s');
  const feed = createEventFeed();
  const got: number[] = [];
  const pull = () => { for (const e of feed(w)) got.push((e.payload as { n: number }).n); };
  for (let i = 0; i < 12; i++) { w.step(1); pull(); }
  assert.deepEqual(got, [0, 5, 10]);
  const snap = w.netState();
  w.restoreNetState({ ...snap, frame: 4 });
  extra = true;
  w.step(8); // refaz 4..11
  pull();
  assert.deepEqual(got, [0, 5, 10, 777], 'only the event that did not exist before');
});
