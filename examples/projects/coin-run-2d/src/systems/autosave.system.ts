/**
 * CONCEITUAL. Salva progresso quando a fase termina. O save acontece em
 * resposta a um evento de jogo, então é testável e aparece no trace.
 */
import { defineSystem } from '@vibe-engine/engine';
import { saves } from '@vibe-engine/engine/save';
import { LevelFinished } from '../events/gameplay.events.ts';
import { Progress } from '../saves/progress.save.ts';

export const Autosave = defineSystem('gameplay.autosave', {
  stage: 'postPhysics',
  after: ['gameplay.rules'],
  reads: [LevelFinished],

  update({ events, scene, time }) {
    for (const finished of events.read(LevelFinished)) {
      if (finished.status !== 'won') continue;
      saves.update(Progress, 'auto', (p) => {
        const next = scene.next;
        if (next && !p.unlockedLevels.includes(next)) p.unlockedLevels.push(next);
        p.bestScores[scene.id] = Math.max(p.bestScores[scene.id] ?? 0, finished.score);
        p.totalCoins += finished.score;
        p.lastLevel = next ?? scene.id;
        p.playTimeSeconds += time.elapsed;
      });
    }
  },
});
