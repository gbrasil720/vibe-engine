import { defineListener, type World } from '@vibe-engine/core';
import { ParticleBurst, Transform2D } from '@vibe-engine/2d';
import { BulletImpact, CoinCollected, EnemyDefeated, EnemyHit, PlayerJumped, PlayerLanded, ShotFired } from '../events/gameplay.events.ts';

/**
 * Partículas dos acontecimentos (visuais; o pedido fica no log de eventos).
 * Listeners rodam antes do despawn do fim do stage: moeda e inimigo ainda existem aqui.
 */
export const ParticleEffects = defineListener('effects.particles', (on) => {
  const pos = (world: World, id: string) => (world.exists(id) ? world.entity(id).read(Transform2D) : null);
  on(PlayerJumped, (_e, { world, emit }) => { const p = pos(world, 'player'); if (p) emit(ParticleBurst, { x: p.x, y: p.y + 12, preset: 'dust' }); });
  on(PlayerLanded, (e, { world, emit }) => { const p = pos(world, 'player'); if (p) emit(ParticleBurst, { x: p.x, y: p.y + 12, preset: 'dust', config: { count: e.airTicks > 40 ? 12 : 6 } }); });
  on(CoinCollected, (e, { world, emit }) => { const c = pos(world, e.coin); if (c) emit(ParticleBurst, { x: c.x, y: c.y, preset: 'coin' }); });
  on(EnemyHit, (e, { world, emit }) => { const p = pos(world, e.enemy); if (p) emit(ParticleBurst, { x: p.x, y: p.y + 4, preset: 'sparks' }); });
  on(EnemyDefeated, (e, { world, emit }) => { const p = pos(world, e.enemy); if (p) emit(ParticleBurst, { x: p.x, y: p.y + 4, preset: 'explosion' }); });
  on(BulletImpact, (e, { emit }) => emit(ParticleBurst, { x: e.x, y: e.y, preset: 'sparks', config: { count: 6 } }));
  on(ShotFired, (e, { world, emit }) => {
    const g = pos(world, 'gun');
    if (g) emit(ParticleBurst, { x: g.x + e.dir.x * 10, y: g.y + e.dir.y * 10, preset: 'sparks', config: { count: 4, angle: [-25, 25], speed: [60, 120], gravity: 0 }, angle: (Math.atan2(e.dir.y, e.dir.x) * 180) / Math.PI });
  });
});
