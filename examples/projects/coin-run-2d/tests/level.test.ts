/**
 * CONCEITUAL. Testes de regra de jogo, replay e render.
 */
import { gameTest, expect } from '@vibe-engine/engine/test';
import { GameState } from '../src/components/game-state.component.ts';
import { CoinCollected, PlayerHurt, LevelFinished } from '../src/events/gameplay.events.ts';

gameTest('touching a coin adds score and removes the coin', async ({ game }) => {
  await game.start({ scene: 'level-1', seed: 1 });
  await game.input.hold('move', 1, { until: () => game.events(CoinCollected).length >= 1, maxFrames: 120 });

  expect(game.entity('coin-1').exists()).toBe(false);
  expect(game.entity('game').read(GameState).score).toBe(1);
  expect(game.events(CoinCollected)[0]?.payload).toMatchObject({ coin: 'coin-1', value: 1, score: 1 });
});

gameTest('slime hurts once, then player is invulnerable', async ({ game }) => {
  await game.start({ scene: 'level-1', seed: 1, overrides: { player: { Transform2D: { x: 240 } } } });
  await game.input.hold('move', 1, { frames: 120 });

  expect(game.events(PlayerHurt)).toHaveLength(1);
  expect(game.entity('game').read(GameState).lives).toBe(2);
});

gameTest('falling in a pit loses the level', async ({ game }) => {
  await game.start({ scene: 'level-1', seed: 1, overrides: { player: { Transform2D: { x: 450, y: 0 } } } });
  await game.until(() => game.events(LevelFinished).length > 0, { maxFrames: 300 });
  expect(game.events(LevelFinished)[0]?.payload.status).toBe('lost');
});

/**
 * Replay: uma sequência de inputs gravada (por humano no preview ou por um
 * agente) vira teste de regressão. `vibe dev` grava com a tecla F9;
 * via MCP: `capture_trace`.
 */
gameTest('recorded speedrun still finishes the level with all coins', async ({ game }) => {
  const run = await game.replay('tests/fixtures/speedrun.inputs.json', { scene: 'level-1', seed: 1 });

  expect(run.events(LevelFinished)[0]?.payload).toEqual({ status: 'won', score: 8 });
  expect(run.frames).toBeLessThan(900); // ≤ 15 s
});

/**
 * Teste visual: só roda com renderer (`vibe test --render`, ou no CI com
 * browser headless). Complementa, não substitui, os asserts de estado.
 */
gameTest.render('HUD shows score and lives', async ({ game }) => {
  await game.start({ scene: 'level-1', seed: 1 });
  await game.step(1);

  expect(game.entity('hud').text()).toBe('moedas 0/8   vidas 3'); // estado primeiro
  await expect(await game.screenshot({ camera: 'camera' })).toMatchImage('hud-start.png', { tolerance: 0.01 });
});
