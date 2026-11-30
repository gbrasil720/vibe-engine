import { defineSystem } from '@vibe-engine/core';
import { Collider2D, Grounded, RigidBody2D, Sprite, Transform2D } from '@vibe-engine/2d';
import { Fighter } from '../components/fighter.component.ts';
import { Arena, Bullet, Gun } from '../components/gun.component.ts';
import { ShotFired } from '../events/combat.events.ts';

/** Mira e tiro de cada jogador. Ids das balas são `bullet-<player>-<n>`: a bala prevista no cliente é a mesma que o servidor cria. */
export const GunControl = defineSystem('gun.control', {
  after: ['fighter.controller'],
  query: [Gun, Transform2D, Sprite],
  update({ entities, world, inputOf, emit }) {
    for (const g of entities) {
      const gun = g.write(Gun);
      const fighterId = `fighter-${gun.owner}`;
      if (!world.exists(fighterId)) continue;
      const owner = world.entity(fighterId);
      const f = owner.read(Fighter);
      const input = inputOf(gun.owner);
      g.write(Sprite).alpha = f.respawn > 0 ? 0 : 1;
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
      t.scaleY = dir.x < 0 ? -1 : 1;

      if (gun.cooldown > 0) gun.cooldown--;
      if (!input.down('fire') || gun.cooldown > 0 || f.respawn > 0 || world.entity('arena').read(Arena).status === 'over') continue;
      gun.cooldown = gun.rate;
      gun.shots++;
      gun.kick = 3;
      const body = owner.write(RigidBody2D);
      body.velocity.x -= dir.x * gun.recoil;
      if (!owner.has(Grounded)) body.velocity.y -= dir.y * gun.recoil * 0.6;
      const id = `bullet-${gun.owner}-${gun.shots}`;
      world.spawn(id, [
        Transform2D({ x: t.x + dir.x * 10, y: t.y + dir.y * 10 }),
        Sprite({ asset: 'sprites/bullet', layer: 4 }),
        RigidBody2D({ type: 'kinematic', velocity: { x: dir.x * gun.bulletSpeed, y: dir.y * gun.bulletSpeed } }),
        Collider2D.circle({ radius: 2, trigger: true }),
        Bullet({ owner: gun.owner }),
      ]);
      emit(ShotFired, { gun: g.id, bullet: id, dir: { x: dir.x, y: dir.y } });
    }
  },
});

export const BulletLifetime = defineSystem('gun.bullet-lifetime', {
  query: [Bullet],
  update({ entities, world }) {
    for (const e of entities) if (--e.write(Bullet).ttl <= 0) world.despawn(e.id);
  },
});
