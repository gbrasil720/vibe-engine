/**
 * Pulo com gameTest (#36): a sessão abre pausada no tick 0 e só anda com
 * step/hold/until. Falhas saem com tick, cena, seed, últimos inputs e eventos.
 */
import assert from 'node:assert/strict';
import { gameTest } from '@vibe-engine/cli/test';
import { Grounded, RigidBody2D, Transform2D } from '@vibe-engine/2d';
import { Player } from '../src/components/player.component.ts';
import { PlayerJumped } from '../src/events/gameplay.events.ts';

const GRAVITY = 900; // physics.gravity em vibe.config.ts

gameTest('full jump reaches v²/2g and lands again, one PlayerJumped', async ({ game }) => {
  await game.start({ scene: 'level-1', seed: 1 });
  game.until(() => game.entity('player').has(Grounded), { maxFrames: 60 });
  game.step(5);
  const player = game.entity('player');
  const groundY = player.read(Transform2D).y;
  const v = player.read(Player).jump;

  let peak = groundY;
  game.input.hold('jump', true, { until: () => { peak = Math.min(peak, player.read(Transform2D).y); return game.frame > 0 && player.read(RigidBody2D).velocity.y > 0; }, maxFrames: 60 });
  const height = groundY - peak;
  assert.ok(Math.abs(height - (v * v) / (2 * GRAVITY)) < 4, `jump height ${height.toFixed(1)} px, expected ≈ ${((v * v) / (2 * GRAVITY)).toFixed(1)}`);

  game.until(() => player.has(Grounded), { maxFrames: 120 });
  assert.ok(Math.abs(player.read(Transform2D).y - groundY) < 1, 'lands back on the same ground');
  assert.equal(game.events(PlayerJumped).length, 1);
});

gameTest('tapping jump cuts it short (variable jump)', async ({ game }) => {
  await game.start({ scene: 'level-1', seed: 1 });
  game.until(() => game.entity('player').has(Grounded), { maxFrames: 60 });
  game.step(5);
  const player = game.entity('player');
  const groundY = player.read(Transform2D).y;
  game.input.hold('jump', true, { frames: 3 });
  let peak = groundY;
  game.until(() => { peak = Math.min(peak, player.read(Transform2D).y); return player.has(Grounded); }, { maxFrames: 120 });
  assert.ok(groundY - peak < 30, `short hop, got ${(groundY - peak).toFixed(1)} px`);
});
