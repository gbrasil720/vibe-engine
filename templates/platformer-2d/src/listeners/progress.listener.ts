import { defineListener } from '@vibe-engine/core';
import { LevelCompleted, PlayerHurt } from '../events/gameplay.events.ts';
import { Progress } from '../saves/progress.save.ts';
import { Player } from '../components/player.component.ts';

/** Grava recordes quando algo marcante acontece (fim de fase, game over). */
export const ProgressRecords = defineListener('progress.records', (on) => {
  on(LevelCompleted, (e, { saves, scene }) => saves.update(Progress, 'default', (p) => {
    p.bestCoins = Math.max(p.bestCoins, e.coins);
    p.levelReached = Math.max(p.levelReached, scene.next ? e.level + 1 : e.level);
    if (!scene.next) p.wins++;
  }));
  on(PlayerHurt, (e, { saves, world }) => {
    if (e.livesLeft > 0) return;
    const coins = world.entity('player').read(Player).coins;
    saves.update(Progress, 'default', (p) => { p.bestCoins = Math.max(p.bestCoins, coins); });
  });
});
