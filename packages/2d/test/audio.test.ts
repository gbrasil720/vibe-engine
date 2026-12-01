/** Áudio posicional 2D (#119): `at: entityId` vira a posição do Transform2D no evento; AudioSource é estado. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AudioSource, World, defineSystem } from '@vibe-engine/core';
import { Transform2D } from '@vibe-engine/2d';

test('audio.play at an entity puts its Transform2D position (at emit time) in the event', () => {
  const w = new World({ assets: { 'audio/shot': 'audio' } });
  w.spawn('enemy', [Transform2D({ x: 40, y: -12 })]);
  w.addSystems([defineSystem('test.shoot', { update: ({ audio, world, time }) => {
    if (time.tick !== 1) return;
    audio.play('audio/shot', { at: 'enemy' });
    world.entity('enemy').write(Transform2D).x = 999; // depois de tocar: o evento guarda onde foi
  } })]);
  w.step(2);
  const e = w.observe({ entityIds: [] }).events.find((x) => x.name === 'audio.played');
  assert.deepEqual(e?.payload, { sound: 'audio/shot', volume: 1, pitch: 1, bus: 'sfx', at: { x: 40, y: -12 } });
});

test('AudioSource: loop state lives in the component (playing flag), validated against the catalog', () => {
  const w = new World({ assets: { 'audio/fire': 'audio', 'sprites/fire': 'image' } });
  w.spawn('campfire', [Transform2D({ x: 10, y: 20 }), AudioSource({ sound: 'audio/fire', volume: 0.5 })]);
  assert.deepEqual(w.entity('campfire').read(AudioSource), { sound: 'audio/fire', volume: 0.5, pitch: 1, bus: 'sfx', playing: true });
  w.entity('campfire').write(AudioSource).playing = false;
  assert.equal(w.entity('campfire').read(AudioSource).playing, false);
  assert.throws(() => w.spawn('bad', [AudioSource({ sound: 'sprites/fire' })]), /is a image, expected audio/);
});
