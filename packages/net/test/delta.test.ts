import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRandom, type NetState } from '@vibe-engine/core';
import { applyDelta, diffState } from '../src/delta.ts';

const state = (frame: number, entities: NetState['entities']): NetState => ({ frame, scene: 's', states: [], inputs: { current: {}, previous: {} }, frozenUntil: 0, paused: false, entities });
const ent = (components: Record<string, unknown>, hidden = false) => ({ hidden, scope: null, components });

test('delta: only what changed travels; applying it to the base gives the exact next state (order included)', () => {
  const map = ent({ Tilemap: { tiles: Array.from({ length: 2000 }, (_, i) => i % 7) } });
  const a = state(10, [['map', map], ['p1', ent({ T: { x: 1 }, Hp: { v: 5 } })], ['p2', ent({ T: { x: 9 } })]]);
  const b = state(13, [['map', map], ['p1', ent({ T: { x: 4 }, Hp: { v: 5 } })], ['bullet', ent({ T: { x: 0 } })]]);
  const d = diffState(10, a, b);
  assert.deepEqual(d.removed, ['p2']);
  assert.deepEqual(d.added.map(([id]) => id), ['bullet']);
  assert.deepEqual(d.changed, [['p1', { patch: { T: { x: 4 } } }]], 'only the changed field of the changed component, not Hp, not the map');
  assert.equal(d.order, undefined, 'order is deducible');
  assert.deepEqual(applyDelta(a, d), b);
  assert.ok(JSON.stringify(d).length < JSON.stringify(b).length / 10, 'much smaller than the full state');
});

test('delta: random states round-trip (adds, removes, reorders, hidden, removed components)', () => {
  const r = createRandom(7);
  let prev = state(0, [['a', ent({ X: { v: 0 } })]]);
  for (let i = 1; i < 300; i++) {
    const ents = prev.entities.filter(() => r.float() > 0.15).map(([id, e]) => [id, ent(Object.fromEntries(Object.entries(e.components).filter(() => r.float() > 0.1).map(([k, v]) => [k, r.float() > 0.5 ? { v: r.int(0, 9) } : v])), r.float() > 0.9)] as NetState['entities'][number]);
    for (let k = 0; k < r.int(0, 3); k++) ents.splice(r.int(0, ents.length), 0, [`e${i}-${k}`, ent({ X: { v: i }, Y: { w: k } })]);
    if (r.float() > 0.8) ents.reverse();
    const next = state(i, ents);
    assert.deepEqual(applyDelta(prev, diffState(i - 1, prev, next)), next, `step ${i}`);
    prev = next;
  }
});
