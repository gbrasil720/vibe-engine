import { PostEffect, defineListener } from '@vibe-engine/core';
import { CameraShake, Transform2D } from '@vibe-engine/2d';
import { Shockwave } from '../components/shockwave.component.ts';
import { EnemyDefeated, EnemyHit, PlayerHurt, PlayerLanded, ShotFired } from '../events/gameplay.events.ts';

/**
 * Game feel dos impactos: tremor de tela (visual), hit-stop (a simulação para
 * alguns ticks, igual no replay) e onda de choque ao derrotar inimigo (uma entidade
 * com PostEffect `shockwave`, que `effects.shockwave` expande e apaga). Ajuste os números aqui.
 */
export const Feedback = defineListener('juice.feedback', (on) => {
  on(ShotFired, (_e, { emit }) => emit(CameraShake, { amount: 0.6, seconds: 0.06 }));
  on(EnemyHit, (_e, { emit, hitStop }) => { emit(CameraShake, { amount: 1, seconds: 0.08 }); hitStop(1); });
  on(EnemyDefeated, (e, { emit, hitStop, world }) => {
    emit(CameraShake, { amount: 2.5, seconds: 0.18 });
    hitStop(4);
    const at = world.exists(e.enemy) ? world.entity(e.enemy).read(Transform2D) : null;
    if (at) world.spawn(`shockwave-${e.enemy}`, [Shockwave(), PostEffect({ shader: 'shockwave', uniforms: { center: { x: at.x, y: at.y }, progress: 0, radius: 40, width: 8, strength: 3 } })]);
  });
  on(PlayerHurt, (_e, { emit, hitStop }) => { emit(CameraShake, { amount: 3.5, seconds: 0.3 }); hitStop(5); });
  on(PlayerLanded, (e, { emit }) => { if (e.airTicks > 40) emit(CameraShake, { amount: 1.2, seconds: 0.1 }); });
});
