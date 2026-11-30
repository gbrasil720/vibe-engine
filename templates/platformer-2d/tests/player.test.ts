/**
 * Smoke test headless do template (#20): só estado e eventos, sem tela.
 * Roda com `pnpm test`; o mesmo jogo abre no browser com `pnpm dev`.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { openScene } from '@vibe-engine/cli';
import { Grounded, RigidBody2D, Transform2D } from '@vibe-engine/2d';
import { Player } from '../src/components/player.component.ts';

const root = fileURLToPath(new URL('..', import.meta.url));
const level = (seed = 1) => openScene(root, { scene: 'level-1', seed });

test('the player falls, lands on the ground and is Grounded', async () => {
  const w = await level();
  w.step(60);
  const player = w.observe({ entityIds: ['player'] }).entities.player!;
  assert.ok('Grounded' in player, 'grounded after landing');
  assert.ok(Math.abs((player.Transform2D as { y: number }).y - 268) < 1, 'rests on top of the ground');
});

test('move walks right; jump only works on the ground', async () => {
  const w = await level();
  w.step(60);
  const x0 = w.entity('player').read(Transform2D).x;
  w.input.set('move', 1);
  w.step(30);
  assert.ok(w.entity('player').read(Transform2D).x > x0 + 60, 'walked right');
  w.input.set('move', 0);

  w.input.press('jump');
  w.step(2);
  assert.ok(w.entity('player').read(RigidBody2D).velocity.y < -300, 'jumped');
  assert.equal(w.entity('player').has(Grounded), false);
  w.step(5);
  const vy = w.entity('player').read(RigidBody2D).velocity.y;
  w.input.press('jump'); // no ar: ignorado
  w.step(1);
  assert.ok(w.entity('player').read(RigidBody2D).velocity.y > vy, 'no double jump');
  w.step(90);
  assert.ok(w.entity('player').has(Grounded), 'lands again');
});

test('walking into a coin collects it', async () => {
  const w = await level();
  w.step(30);
  w.input.set('move', 1);
  w.step(90); // coin-1 fica em x=300, na altura do player
  assert.equal(w.entity('player').read(Player).coins, 1);
  assert.equal(w.exists('coin-1'), false);
});

test('same seed and inputs give equal snapshots (replay of a recording)', async () => {
  const play = async (w: Awaited<ReturnType<typeof level>>) => {
    w.input.set('move', 1);
    w.step(40);
    w.input.press('jump');
    w.step(120);
    return w;
  };
  const live = await play(await level(7));
  const replay = await level(7);
  replay.input.schedule(live.input.recorded());
  replay.step(160);
  assert.equal(replay.hash(), live.hash());
  assert.deepEqual(replay.observe(), live.observe());
});

test('vibe run --headless --json works on the template', () => {
  const bin = fileURLToPath(import.meta.resolve('@vibe-engine/cli').replace(/index\.ts$/, 'bin.ts'));
  const out = JSON.parse(execFileSync(process.execPath, [bin, 'run', '--headless', '--frames', '60', '--entities', 'player', '--json'], { cwd: root, encoding: 'utf8' }));
  assert.equal(out.scene, 'level-1');
  assert.ok('Grounded' in out.entities.player);
  assert.ok('Transform2D' in out.entities.player);
});
