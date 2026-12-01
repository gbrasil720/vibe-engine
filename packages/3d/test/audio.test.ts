/** Áudio posicional 3D (#119): `at: entityId` vira a posição do Transform3D (metros) no evento. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { World, defineSystem } from '@vibe-engine/core';
import { Transform3D } from '@vibe-engine/3d';

test('audio.play at an entity puts its Transform3D position in the event', () => {
  const w = new World({ assets: { 'audio/coin': 'audio' } });
  w.spawn('coin', [Transform3D({ position: { x: 2, y: 0.5, z: -3 } })]);
  w.addSystems([defineSystem('test.pickup', { update: ({ audio, time }) => { if (time.tick === 1) audio.play('audio/coin', { at: 'coin', volume: 0.7 }); } })]);
  w.step(2);
  const e = w.observe({ entityIds: [] }).events.find((x) => x.name === 'audio.played');
  assert.deepEqual(e?.payload, { sound: 'audio/coin', volume: 0.7, pitch: 1, bus: 'sfx', at: { x: 2, y: 0.5, z: -3 } });
});
