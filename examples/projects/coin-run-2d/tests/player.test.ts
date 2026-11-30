/**
 * CONCEITUAL. Testes de gameplay headless: sem tela, sem tempo real.
 *
 * `game` é uma sessão do Runtime Controller criada pausada no frame 0.
 * Nada avança sem `step`/`hold`, então cada teste é reproduzível.
 * Os mesmos comandos existem no MCP (`game_step`, `send_input`...).
 */
import { gameTest, expect } from '@vibe-engine/engine/test';
import { Transform2D, Grounded } from '@vibe-engine/engine/2d';
import { Player } from '../src/components/player.component.ts';
import { PlayerJumped } from '../src/events/gameplay.events.ts';

gameTest('player lands on the ground after spawn', async ({ game }) => {
  await game.start({ scene: 'level-1', seed: 1 });
  await game.step(60);
  expect(game.entity('player')).toHave(Grounded);
});

gameTest('holding right moves the player right', async ({ game }) => {
  await game.start({ scene: 'level-1', seed: 1 });
  await game.step(30); // assenta no chão

  const before = game.entity('player').read(Transform2D).x;
  await game.input.hold('move', 1, { frames: 60 });
  const after = game.entity('player').read(Transform2D).x;

  // 140 px/s por 1 s, com tolerância para aceleração/atrito
  expect(after - before).toBeCloseTo(140, { within: 5 });
  expect(game.entity('player').read(Player).facing).toBe('right');
});

gameTest('jump reaches expected height and lands', async ({ game }) => {
  await game.start({ scene: 'level-1', seed: 1 });
  await game.step(30);
  const groundY = game.entity('player').read(Transform2D).y;

  await game.input.press('jump'); // 1 tick apertado
  const peak = await game.track(() => game.entity('player').read(Transform2D).y, {
    frames: 60,
    reduce: Math.min, // y para baixo: menor y = mais alto
  });

  // v²/2g = 360²/(2·980) ≈ 66 px
  expect(groundY - peak).toBeCloseTo(66, { within: 4 });
  await game.until(() => game.entity('player').has(Grounded), { maxFrames: 120 });
  expect(game.events(PlayerJumped)).toHaveLength(1);
});

gameTest('coyote time: can still jump 4 ticks after leaving a ledge', async ({ game }) => {
  // Fixture: player posicionado na borda de uma plataforma.
  await game.start({ scene: 'level-1', seed: 1, overrides: { player: { Transform2D: { x: 286, y: 150 } } } });
  await game.step(10);
  await game.input.hold('move', 1, { until: () => !game.entity('player').has(Grounded), maxFrames: 60 });

  await game.step(4);
  await game.input.press('jump');
  await game.step(1);

  expect(game.events(PlayerJumped).at(-1)?.payload.fromGround).toBe(false);
});

gameTest('jump buffer: jump pressed 3 ticks before landing still fires', async ({ game }) => {
  await game.start({ scene: 'level-1', seed: 1, overrides: { player: { Transform2D: { y: 120 } } } });
  await game.until(() => {
    const vy = game.entity('player').velocity2D().y;
    const y = game.entity('player').read(Transform2D).y;
    return vy > 0 && y > 210; // caindo, perto do chão
  }, { maxFrames: 120 });

  await game.input.press('jump');
  await game.until(() => game.events(PlayerJumped).length > 0, { maxFrames: 10 });
  expect(game.events(PlayerJumped)).toHaveLength(1);
});
