import { defineListener } from '@vibe-engine/core';
import { CoinCollected, EnemyDefeated, EnemyHit, LevelCompleted, PlayerHurt, PlayerJumped, ShotFired } from '../events/gameplay.events.ts';

/**
 * Som de cada acontecimento do jogo. As regras só emitem eventos; quem decide
 * o som é este listener. Variação de pitch vem do `random` (determinístico).
 */
export const SoundEffects = defineListener('audio.sfx', (on) => {
  on(PlayerJumped, (_e, { audio, random }) => audio.play('audio/jump', { volume: 0.6, pitch: 0.95 + random.float() * 0.1 }));
  on(CoinCollected, (_e, { audio }) => audio.play('audio/coin', { volume: 0.7 }));
  on(ShotFired, (_e, { audio, random }) => audio.play('audio/shoot', { volume: 0.4, pitch: 0.9 + random.float() * 0.2 }));
  on(EnemyHit, (_e, { audio }) => audio.play('audio/enemy-hit', { volume: 0.6 }));
  on(EnemyDefeated, (e, { audio }) => audio.play(e.how === 'stomp' ? 'audio/stomp' : 'audio/enemy-defeat', { volume: 0.7 }));
  on(PlayerHurt, (e, { audio }) => audio.play(e.livesLeft <= 0 ? 'audio/game-over' : 'audio/hurt', { volume: 0.8 }));
  on(LevelCompleted, (_e, { audio }) => audio.play('audio/level-complete', { volume: 0.8 }));
});
