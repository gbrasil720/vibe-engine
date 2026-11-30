/**
 * CONCEITUAL. Regras de fim de fase: queda no buraco, vitória, derrota.
 * Troca de cena é um comando para a engine, não um side effect escondido.
 */
import { defineSystem } from '@vibe-engine/engine';
import { Transform2D } from '@vibe-engine/engine/2d';
import { Player } from '../components/player.component.ts';
import { GameState } from '../components/game-state.component.ts';
import { LevelFinished } from '../events/gameplay.events.ts';

const FALL_LIMIT_Y = 400;

export const LevelRules = defineSystem('gameplay.rules', {
  stage: 'postPhysics',
  after: ['gameplay.contacts'], // ordem explícita entre systems da mesma fase
  query: [Player, Transform2D],

  update({ world, entities, emit, scene }) {
    const game = world.entity('game').write(GameState);

    for (const e of entities) {
      if (e.read(Transform2D).y > FALL_LIMIT_Y) game.lives = 0;
    }
    if (game.lives <= 0) game.status = 'lost';

    if (game.status !== 'playing' && !game.finished) {
      game.finished = true; // estado fica em componente: aparece no snapshot e no replay
      emit(LevelFinished, { status: game.status, score: game.score });
      // Espera 2 s (contados em ticks, determinístico) e troca de cena.
      const delay = { seconds: 2 };
      if (game.status === 'won') scene.go(scene.next ?? scene.id, { delay });
      else scene.restart({ delay });
    }
  },
});
