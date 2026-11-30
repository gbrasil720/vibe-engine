/**
 * CONCEITUAL. Salva progresso quando a fase termina. O save acontece em
 * resposta a um evento de jogo, então é testável e aparece no trace.
 */
import { defineSystem } from '@vibe-engine/engine';
import { saves } from '@vibe-engine/engine/save';
import { LevelFinished } from '../events/gameplay.events.ts';
import { Progress } from '../saves/progress.save.ts';

export const Autosave = defineSystem({
  id: 'gameplay.autosave',
  stage: 'postPhysics',
  after: ['gameplay.rules'],
  reads: [LevelFinished],

  update({ events, scene, time }) {
    for (const { payload } of events.read(LevelFinished)) {
      if (payload.status !== 'won') continue;
      saves.update(Progress, 'auto', (p) => {
        const next = scene.nextId();
        if (next && !p.unlockedLevels.includes(next)) p.unlockedLevels.push(next);
        p.bestScores[scene.id] = Math.max(p.bestScores[scene.id] ?? 0, payload.score);
        p.totalCoins += payload.score;
        p.lastLevel = next ?? scene.id;
        p.playTimeSeconds += time.seconds;
      });
    }
  },
});
