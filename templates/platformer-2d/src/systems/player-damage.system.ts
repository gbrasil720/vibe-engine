import { defineSystem } from '@vibe-engine/core';
import { RigidBody2D, Sprite, Transform2D } from '@vibe-engine/2d';
import { Player } from '../components/player.component.ts';
import { Level } from '../components/level.component.ts';
import { PlayerHurt } from '../events/gameplay.events.ts';

const INVULNERABLE_TICKS = 90;

/** Dano, piscar enquanto invulnerável, cair do mapa e game over. */
export const PlayerDamage = defineSystem('player.damage', {
  stage: 'postPhysics',
  after: ['gameplay.contacts'],
  query: [Player, Transform2D, RigidBody2D, Sprite],
  reads: [PlayerHurt],
  update({ entities, events, world, scene }) {
    const level = world.entity('level').write(Level);
    for (const e of entities) {
      const p = e.write(Player);
      const tr = e.read(Transform2D);
      let hurt = events.read(PlayerHurt).length > 0 && p.invulnerable === 0;

      // Caiu do mapa: perde vida e volta para o início.
      if (tr.y > level.height + 48) {
        hurt = true;
        p.invulnerable = 0;
        const t = e.write(Transform2D);
        t.x = p.spawn.x;
        t.y = p.spawn.y;
        e.write(RigidBody2D).velocity = { x: 0, y: 0 };
      }

      if (hurt && level.status === 'playing') {
        p.lives = Math.max(0, p.lives - 1);
        p.invulnerable = INVULNERABLE_TICKS;
        e.write(RigidBody2D).velocity.y = -200;
        if (p.lives === 0) {
          p.frozen = true;
          level.status = 'game-over';
          scene.go('level-1', { params: { lives: 3, coins: 0 }, delay: { seconds: 2 } });
        }
      } else if (p.invulnerable > 0) {
        p.invulnerable--;
      }
      e.write(Sprite).alpha = p.invulnerable > 0 && Math.floor(p.invulnerable / 5) % 2 === 0 ? 0.35 : 1;
    }
  },
});
