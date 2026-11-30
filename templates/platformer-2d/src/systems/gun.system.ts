import { defineSystem } from '@vibe-engine/core';
import { Collider2D, Grounded, RigidBody2D, Sprite, Transform2D } from '@vibe-engine/2d';
import { Player } from '../components/player.component.ts';
import { Bullet, Gun } from '../components/gun.component.ts';
import { ShotFired } from '../events/gameplay.events.ts';

/**
 * Mira e tiro. A arma acompanha o player e aponta para `aim`; o player olha
 * para onde mira. Segurar `fire` dispara a cada `rate` ticks.
 */
export const GunControl = defineSystem('gun.control', {
  after: ['player.controller'],
  query: [Gun, Transform2D],
  update({ entities, world, input, emit }) {
    for (const g of entities) {
      const gun = g.write(Gun);
      if (!gun.owner || !world.exists(gun.owner)) continue;
      const owner = world.entity(gun.owner);
      const [ax, ay] = input.vector('aim');
      const len = Math.hypot(ax, ay);
      if (len > 0) gun.aim = { x: ax / len, y: ay / len };
      const dir = gun.aim;
      const p = owner.read(Transform2D);
      owner.write(Sprite).flipX = dir.x < 0;

      const t = g.write(Transform2D);
      gun.kick *= 0.6;
      if (gun.kick < 0.1) gun.kick = 0;
      t.x = p.x + dir.x * (4 - gun.kick);
      t.y = p.y + 5 + dir.y * (4 - gun.kick);
      t.rotation = Math.atan2(dir.y, dir.x);
      t.scaleY = dir.x < 0 ? -1 : 1; // mirando para a esquerda, a arma não fica de cabeça para baixo

      if (gun.cooldown > 0) gun.cooldown--;
      if (!input.down('fire') || gun.cooldown > 0 || owner.read(Player).frozen) continue;
      gun.cooldown = gun.rate;
      gun.shots++;
      // Recoil: coice visual + empurrão no player (no ar, atirar para baixo dá um impulso para cima).
      gun.kick = 3;
      const body = owner.write(RigidBody2D);
      body.velocity.x -= dir.x * gun.recoil;
      if (!owner.has(Grounded)) body.velocity.y -= dir.y * gun.recoil * 0.6;
      const id = `bullet-${gun.shots}`;
      world.spawn(id, [
        Transform2D({ x: t.x + dir.x * 10, y: t.y + dir.y * 10 }),
        Sprite({ asset: 'sprites/bullet', layer: 4 }),
        RigidBody2D({ type: 'kinematic', velocity: { x: dir.x * gun.bulletSpeed, y: dir.y * gun.bulletSpeed } }),
        Collider2D.circle({ radius: 2, trigger: true }),
        Bullet(),
      ]);
      emit(ShotFired, { bullet: id, dir: { x: dir.x, y: dir.y } });
    }
  },
});

/** Bala some depois de `ttl` ticks (as que acertam somem antes, em gameplay.contacts). */
export const BulletLifetime = defineSystem('gun.bullet-lifetime', {
  query: [Bullet],
  update({ entities, world }) {
    for (const e of entities) {
      const b = e.write(Bullet);
      if (--b.ttl <= 0) world.despawn(e.id);
    }
  },
});
