import { test } from 'node:test';
import assert from 'node:assert/strict';
import { defineComponent, t } from '@vibe-engine/core';

const Player = defineComponent('Player', {
  speed: t.number({ default: 140, min: 0, unit: 'px/s' }),
  facing: t.enum(['left', 'right'], { default: 'right' }),
  lives: t.int({ default: 3, min: 0 }),
  name: t.string({ maxLength: 8 }),
  velocity: t.vec2(),
  target: t.entity(),
  tags: t.array(t.string()),
  scores: t.record(t.string(), t.int()),
  stats: t.object({ hp: t.number({ default: 10 }) }),
  mount: t.optional(t.string()),
});

test('omitted fields get defaults', () => {
  const { value } = Player();
  assert.deepEqual(value, {
    speed: 140, facing: 'right', lives: 3, name: '', velocity: { x: 0, y: 0 }, target: null,
    tags: [], scores: {}, stats: { hp: 10 }, mount: null,
  });
});

test('given fields override defaults and types are inferred', () => {
  const { value } = Player({ speed: 200, facing: 'left', target: 'slime-1' });
  const facing: 'left' | 'right' = value.facing; // erro de tipo se a inferência quebrar
  assert.equal(facing, 'left');
  assert.equal(value.speed, 200);
  assert.equal(value.target, 'slime-1');
});

test('defaults are never shared between instances', () => {
  const a = Player().value;
  const b = Player().value;
  a.tags.push('x');
  a.velocity.x = 5;
  assert.deepEqual(b.tags, []);
  assert.equal(b.velocity.x, 0);
});

test('input objects are copied, not referenced', () => {
  const tags = ['a'];
  const { value } = Player({ tags });
  tags.push('b');
  assert.deepEqual(value.tags, ['a']);
});

test('validation errors name the component and field path', () => {
  assert.throws(() => Player({ speed: -1 }), /Player\.speed: expected >= 0, got -1/);
  assert.throws(() => Player({ lives: 1.5 }), /Player\.lives: expected integer/);
  assert.throws(() => Player({ facing: 'up' as never }), /Player\.facing: expected one of \["left","right"\]/);
  assert.throws(() => Player({ name: 'toolongname' }), /Player\.name: expected at most 8 chars/);
  assert.throws(() => Player({ speed: Number.NaN }), /Player\.speed: expected finite number, got NaN/);
  assert.throws(() => Player({ tags: ['ok', 3 as never] }), /Player\.tags\[1\]: expected string/);
  assert.throws(() => Player({ scores: { a: 'x' as never } }), /Player\.scores\.a: expected finite number/);
  assert.throws(() => Player({ velocity: { x: 1 } as never }), /Player\.velocity\.y: expected finite number/);
  assert.throws(() => Player({ nope: 1 } as never), /Player\.nope: unknown field/);
});

test('check() validates a full value (used after systems write)', () => {
  const v = Player().value;
  assert.equal(Player.check(v), null);
  (v as { lives: number }).lives = -2;
  assert.match(Player.check(v) ?? '', /Player\.lives: expected >= 0/);
});

test('tag components have no fields', () => {
  const Grounded = defineComponent('Grounded', {});
  assert.deepEqual(Grounded().value, {});
  assert.equal(Grounded.id, 'Grounded');
});

test('ids must be PascalCase and defaults must be valid', () => {
  assert.throws(() => defineComponent('player', {}), /PascalCase/);
  assert.throws(() => t.number({ default: -1, min: 0 }), /invalid default for t\.number/);
  assert.throws(() => t.enum([]), /at least one value/);
});

test('quat defaults to identity; color validates hex', () => {
  const C = defineComponent('Look', { rot: t.quat(), tint: t.color() });
  assert.deepEqual(C().value, { rot: { x: 0, y: 0, z: 0, w: 1 }, tint: '#ffffff' });
  assert.throws(() => C({ tint: 'red' }), /Look\.tint: expected color/);
});

test('net options are kept for the networking RFC', () => {
  const P = defineComponent('Owned', { hp: t.number({ net: 'server' }) }, { visibility: 'owner' });
  assert.equal(P.fields.hp?.options.net, 'server');
  assert.equal(P.options.visibility, 'owner');
});
