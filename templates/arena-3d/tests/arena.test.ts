/** Smoke test headless do template 3D (#24): estado e eventos, sem canvas. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { openScene } from '@vibe-engine/cli';
import { PostEffect, type World } from '@vibe-engine/core';
import { Animator, Grounded3D, Mesh, Model, RigidBody3D, Transform3D } from '@vibe-engine/3d';
import { Player } from '../src/components/player.component.ts';
import { Game } from '../src/components/game.component.ts';

const root = fileURLToPath(new URL('..', import.meta.url));
const open = (seed = 1) => openScene(root, { scene: 'arena', seed });
const pos = (w: World, id: string) => w.entity(id).read(Transform3D).position;
function teleport(w: World, x: number, y: number, z: number) {
  w.entity('player').write(Transform3D).position = { x, y, z };
  w.entity('player').write(RigidBody3D).velocity = { x: 0, y: 0, z: 0 };
}

test('3D: the player lands on the floor (top of layer 0, y=1) and is Grounded3D', async () => {
  const w = await open();
  w.step(40);
  assert.ok(w.entity('player').has(Grounded3D));
  assert.ok(Math.abs(pos(w, 'player').y - 1.7) < 0.05, `capsule center at 1 + 0.7, got ${pos(w, 'player').y}`);
});

test('3D: W moves forward (+z), D moves right (+x); walls block; the body faces where it moves', async () => {
  const w = await open();
  w.step(30);
  const z0 = pos(w, 'player').z;
  w.input.set('move', [0, -1]);
  w.step(30);
  assert.ok(pos(w, 'player').z > z0 + 1.5, 'moved forward');
  w.input.set('move', [1, 0]);
  w.step(200);
  assert.ok(pos(w, 'player').x < 13 - 0.3, 'stopped by the east wall (x=13)');
  assert.ok(Math.abs(w.entity('player').read(Player).yaw - Math.PI / 2) < 0.2, 'faces +x');
});

test('3D: the model plays idle, walk/sprint when moving, and the air clip in a jump (state, not pixels)', async () => {
  const w = await open();
  const clip = () => w.entity('player-model').read(Animator).clip;
  w.step(40);
  assert.equal(clip(), 'idle');
  w.input.set('move', [0, -1]);
  w.step(5);
  assert.equal(clip(), 'walk', 'accelerating');
  w.step(30);
  assert.equal(clip(), 'sprint', 'at full speed');
  assert.ok(Math.abs(w.entity('player-model').read(Transform3D).position.z - pos(w, 'player').z) < 0.2, 'model follows the body');
  w.input.set('jump', true);
  w.step(3);
  assert.equal(w.entity('player-model').read(Animator).speed, 0.5, 'slow sprint in the air');
});

test('3D: jumping onto a crate (1 block high) and collecting the coin on top', async () => {
  const w = await open();
  w.step(30);
  teleport(w, 3.5, 1.8, 1.5); // na frente (mais perto da câmera) do bloco B das linhas 6-7, coluna 3
  w.step(20);
  w.input.set('jump', true);
  w.input.set('move', [0, -1]); // para frente, por cima do bloco
  w.step(20);
  w.input.set('move', [0, 0]); // já está sobre o bloco: solta e deixa cair em cima
  w.step(40);
  w.input.set('jump', false);
  assert.ok(pos(w, 'player').y > 2.5, `on top of the crate, got y=${pos(w, 'player').y}`);
  assert.ok(w.entity('player').read(Player).coins >= 1, 'collected the coin on the crate');
  const sound = w.observe({ entityIds: [] }).events.find((e) => e.name === 'audio.played')?.payload as { sound: string; at: { x: number; y: number; z: number } };
  assert.equal(sound.sound, 'audio/coin');
  assert.ok(Math.abs(sound.at.x - 3.5) < 1 && sound.at.y > 2, `pickup sound comes from the coin on the crate, got ${JSON.stringify(sound.at)}`);
});

test('3D: falling off costs a life and respawns; collecting every coin wins', async () => {
  const w = await open();
  w.step(30);
  teleport(w, 6, -10, 6);
  w.step(2);
  assert.equal(w.entity('player').read(Player).lives, 2);
  assert.ok(pos(w, 'player').y > 1, 'back at the spawn');
  w.entity('player').write(Player).coins = w.entity('game').read(Game).coinsTotal;
  w.step(1);
  assert.equal(w.entity('game').read(Game).status, 'won');
});

test('3D: same seed and inputs give the same hash (deterministic Rapier 3D)', async () => {
  const play = async () => {
    const w = await open(3);
    w.input.set('move', [0.6, -0.8]);
    w.step(60);
    w.input.press('jump');
    w.step(120);
    return w.hash();
  };
  assert.equal(await play(), await play());
});

test('vibe run --headless --json on the 3D template', () => {
  const bin = fileURLToPath(import.meta.resolve('@vibe-engine/cli').replace(/index\.(ts|js)$/, 'bin.$1')); // src no checkout da engine, dist instalado do npm
  const out = JSON.parse(execFileSync(process.execPath, [bin, 'run', '--headless', '--frames', '60', '--entities', 'player', '--json'], { cwd: root, encoding: 'utf8' }));
  assert.equal(out.scene, 'arena');
  assert.ok('Grounded3D' in out.entities.player && 'Transform3D' in out.entities.player);
});

test('3D: toon material on the character and coins, and a subtle vignette post effect (state the renderer reads)', async () => {
  const w = await open();
  w.step(1);
  assert.equal(w.entity('player-model').read(Model).material, 'toon');
  assert.equal(w.entity('coin-1').read(Mesh).material, 'toon');
  assert.deepEqual(w.entity('post').read(PostEffect), { shader: 'vignette', uniforms: { amount: 0.18 }, order: 0 });
});
