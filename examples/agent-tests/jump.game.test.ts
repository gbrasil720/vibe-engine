/** CONCEITUAL: @studio/test ainda não existe. Headless não captura imagens sem renderer. */
import { gameTest } from '@studio/test';
gameTest('jump-and-land', async ({ game, expect }) => {
  await game.start({ scene: 'arena', seed: 7, headless: true });
  await game.input('player', 'jump', 1);
  await game.step(20);
  const mid = await game.entity('player').get('Transform3D.position');
  expect(mid[1]).toBeGreaterThan(1);
  await game.step(120);
  await game.expectEntity('player').toBeGrounded();
});
