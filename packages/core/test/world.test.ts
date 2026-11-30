import { test } from 'node:test';
import assert from 'node:assert/strict';
import { World, type System } from '@vibe-engine/core';

type Body = { y: number; vy: number };

const gravity: System = {
  id: 'gravity',
  update(world, dt) {
    for (const [id, c] of world.query('Body')) {
      const b = c.Body as Body;
      const vy = b.vy - 9.8 * dt;
      const y = Math.max(0, b.y + vy * dt);
      world.set(id, 'Body', { y, vy: y === 0 ? 0 : vy });
      if (y === 0 && b.y > 0) world.emit('landed', { id });
    }
  },
};

function makeWorld() {
  const w = new World({ tickRate: 60 });
  w.addSystem(gravity);
  w.spawn('player', { Body: { y: 2, vy: 0 } });
  w.spawn('crate', { Tag: 'static' });
  return w;
}

test('step(60) advances exactly 60 fixed ticks', () => {
  const w = makeWorld();
  assert.equal(w.step(60), 60);
  const o = w.observe();
  assert.equal(o.frame, 60);
  assert.equal(o.simTimeMs, 1000);
});

test('world does not advance without step', () => {
  const w = makeWorld();
  assert.equal(w.observe().frame, 0);
  assert.equal(w.get<Body>('player', 'Body')?.y, 2);
});

test('systems run and emit events with frame numbers', () => {
  const w = makeWorld();
  w.step(120);
  const landed = w.observe().events.filter((e) => e.name === 'landed');
  assert.equal(landed.length, 1);
  assert.ok(landed[0]!.frame > 0 && landed[0]!.frame <= 120);
  assert.equal(w.get<Body>('player', 'Body')?.y, 0);
});

test('observe filters entities and events, and is detached', () => {
  const w = makeWorld();
  w.step(120);
  const o = w.observe({ entityIds: ['player', 'missing'], sinceFrame: 121 });
  assert.deepEqual(o.entities.map((e) => e.id), ['player']);
  assert.equal(o.events.length, 0);
  (o.entities[0]!.components.Body as Body).y = 99;
  assert.equal(w.get<Body>('player', 'Body')?.y, 0);
});

test('same setup and steps produce identical snapshots', () => {
  const a = makeWorld();
  const b = makeWorld();
  a.step(90);
  b.step(45);
  b.step(45);
  assert.deepEqual(a.observe(), b.observe());
});

test('rejects invalid input', () => {
  const w = makeWorld();
  assert.throws(() => w.spawn('player'), /already exists/);
  assert.throws(() => w.set('ghost', 'Body', {}), /does not exist/);
  assert.throws(() => w.addSystem(gravity), /already registered/);
  assert.throws(() => w.step(-1), RangeError);
  assert.throws(() => w.step(1.5), RangeError);
  assert.throws(() => new World({ tickRate: 0 }), RangeError);
});
