import { defineSystem } from '@vibe-engine/core';
import { RigidBody2D, Sprite, SpriteShader, Transform2D } from '@vibe-engine/2d';
import { Player } from '../components/player.component.ts';
import { Level } from '../components/level.component.ts';
import { PlayerHurt } from '../events/gameplay.events.ts';

const INVULNERABLE_TICKS = 90;
const FLASH_TICKS = 10;

/** Dano, clarão branco no hit, piscar enquanto invulnerável, cair do mapa e game over. */
export const PlayerDamage = defineSystem('player.damage', {
  stage: 'postPhysics',
  after: ['gameplay.contacts'],
  query: [Player, Transform2D, RigidBody2D, Sprite],
  optional: [SpriteShader],
  reads: [PlayerHurt],
  update({ entities, events, world, scene }) {
    const level = world.entity('level').write(Level);
    for (const e of entities) {
      const p = e.write(Player);
      const tr = e.read(Transform2D);
      const hits = events.read(PlayerHurt);
      let hurt = hits.length > 0 && p.invulnerable === 0;
      const source = hits[0] && world.exists(hits[0].by) ? world.entity(hits[0].by).read(Transform2D) : null;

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
        // Knockback: para longe de quem machucou (cair do mapa não empurra).
        const body = e.write(RigidBody2D);
        if (source) {
          const away = Math.sign(tr.x - source.x) || (e.read(Sprite).flipX ? 1 : -1);
          body.velocity = { x: away * p.knockback.x, y: -p.knockback.y };
          p.stun = 14;
        } else {
          body.velocity.y = -200;
        }
        if (p.lives === 0) {
          p.frozen = true;
          level.status = 'game-over';
          scene.go('level-1', { params: { lives: 3, coins: 0 }, delay: { seconds: 2 } });
        }
      } else if (p.invulnerable > 0) {
        p.invulnerable--;
      }
      e.write(Sprite).alpha = p.invulnerable > 0 && Math.floor(p.invulnerable / 5) % 2 === 0 ? 0.35 : 1;
      // Clarão (shader `flash`): 1 no hit, some em FLASH_TICKS. É estado: o teste lê, o renderer só desenha.
      if (e.has(SpriteShader)) e.write(SpriteShader).uniforms.amount = Math.max(0, p.invulnerable - (INVULNERABLE_TICKS - FLASH_TICKS)) / FLASH_TICKS;
    }
  },
});
