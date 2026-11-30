/**
 * CONCEITUAL. Menu e save testados sem tela.
 * Cada teste começa com storage em memória vazio; `saves` permite semear.
 */
import { gameTest, expect } from '@vibe-engine/engine/test';
import { GameState } from '../src/components/game-state.component.ts';
import { Progress } from '../src/saves/progress.save.ts';
import { Settings } from '../src/saves/settings.save.ts';

gameTest('first launch: no "continue" button', async ({ game }) => {
  await game.start({ scene: 'main-menu' });
  expect(game.ui.find('btn-continue')).toBeNull();
  expect(game.ui.focused()).toBe('btn-new-game');
});

gameTest('new game goes to level 1', async ({ game }) => {
  await game.start({ scene: 'main-menu' });
  await game.ui.click('btn-new-game');
  expect(game.scene.id).toBe('level-1');
});

gameTest('keyboard navigation works without a mouse', async ({ game }) => {
  await game.start({ scene: 'main-menu' });
  await game.input.press('ui.down');
  await game.input.press('ui.confirm'); // 2º botão = opções
  expect(game.ui.find('options-panel')?.visible).toBe(true);
});

gameTest('winning a level saves progress and unlocks continue', async ({ game }) => {
  await game.start({ scene: 'level-1', seed: 1 });
  await game.replay('tests/fixtures/speedrun.inputs.json');

  const p = game.saves.read(Progress, 'auto');
  expect(p.bestScores['level-1']).toBe(8);
  expect(p.totalCoins).toBe(8);

  await game.scene.go('main-menu');
  expect(game.ui.find('btn-continue')).not.toBeNull();
});

gameTest('losing does not overwrite the best score', async ({ game }) => {
  game.saves.seed(Progress, 'auto', { bestScores: { 'level-1': 8 }, totalCoins: 8 });
  await game.start({ scene: 'level-1', seed: 1, overrides: { game: { GameState: { lives: 1 } } } });
  await game.entity('game').patch(GameState, { lives: 0 });
  await game.step(1);
  expect(game.saves.read(Progress, 'auto').bestScores['level-1']).toBe(8);
});

gameTest('options persist between sessions', async ({ game }) => {
  await game.start({ scene: 'main-menu' });
  await game.ui.click('btn-options');
  await game.ui.set('opt-music', 0.2);
  await game.ui.click('btn-back');

  await game.restartApp(); // mesma storage, processo "novo"
  await game.ui.click('btn-options');
  expect(game.ui.value('opt-music')).toBe(0.2);
  expect(game.saves.read(Settings, 'default').musicVolume).toBe(0.2);
});

gameTest('a v1 save from an old build migrates to v2', async ({ game }) => {
  game.saves.seedRaw('progress', 'auto', { version: 1, data: { levelsDone: 2, coins: 17 } });
  await game.start({ scene: 'main-menu' });

  const p = game.saves.read(Progress, 'auto');
  expect(p.unlockedLevels).toEqual(['level-1', 'level-2', 'level-3']);
  expect(p.totalCoins).toBe(17);
  expect(p.lastLevel).toBe('level-3');
});

gameTest('corrupted save falls back to defaults and reports it', async ({ game }) => {
  game.saves.seedRaw('progress', 'auto', '{not json');
  await game.start({ scene: 'main-menu' });

  expect(game.ui.find('btn-continue')).toBeNull();
  expect(game.diagnostics()).toContainEqual(expect.objectContaining({ code: 'save.corrupted', save: 'progress/auto' }));
});
