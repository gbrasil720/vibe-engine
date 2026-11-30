import { defineListener } from '@vibe-engine/core';
import { CameraShake } from '@vibe-engine/2d';
import { EnemyDefeated, EnemyHit, PlayerHurt, PlayerLanded, ShotFired } from '../events/gameplay.events.ts';

/**
 * Game feel dos impactos: tremor de tela (visual) e hit-stop (a simulação para
 * alguns ticks, igual no replay). Ajuste os números aqui.
 */
export const Feedback = defineListener('juice.feedback', (on) => {
  on(ShotFired, (_e, { emit }) => emit(CameraShake, { amount: 0.6, seconds: 0.06 }));
  on(EnemyHit, (_e, { emit, hitStop }) => { emit(CameraShake, { amount: 1, seconds: 0.08 }); hitStop(1); });
  on(EnemyDefeated, (_e, { emit, hitStop }) => { emit(CameraShake, { amount: 2.5, seconds: 0.18 }); hitStop(4); });
  on(PlayerHurt, (_e, { emit, hitStop }) => { emit(CameraShake, { amount: 3.5, seconds: 0.3 }); hitStop(5); });
  on(PlayerLanded, (e, { emit }) => { if (e.airTicks > 40) emit(CameraShake, { amount: 1.2, seconds: 0.1 }); });
});
