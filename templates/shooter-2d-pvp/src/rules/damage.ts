/** Dano, morte e explosão, usados pela bala, pelo rifle, pela faca e pela bazuca (rodam igual no servidor e na predição do cliente). */
import type { EntityRef, EventDef, World } from '@vibe-engine/core';
import { RigidBody2D, Sprite, Transform2D, destroyTiles, overlap } from '@vibe-engine/2d';
import { Fighter } from '../components/fighter.component.ts';
import { Arena, Rocket } from '../components/gun.component.ts';
import { FighterHit, FighterKilled, RocketExploded } from '../events/combat.events.ts';

type Emit = <P>(event: EventDef<P>, payload: P) => void;

/** Dano num lutador (bala, rifle, faca): vida, knockback para o lado `dirX`, morte e placar. Falso se não valeu (morto, escudo, o próprio). */
export function hurt(world: World, target: EntityRef, by: string, damage: number, dirX: number, emit: Emit): boolean {
  const f = target.write(Fighter);
  if (f.owner === by || f.respawn > 0 || f.invulnerable > 0) return false;
  f.hp = Math.max(0, f.hp - damage);
  f.lastHitBy = by;
  target.write(RigidBody2D).velocity = { x: Math.sign(dirX || 1) * 160, y: -140 };
  f.stun = 8;
  emit(FighterHit, { fighter: target.id, by, hpLeft: f.hp });
  if (f.hp === 0) kill(world, target, by, emit);
  return true;
}

export function kill(world: World, e: EntityRef, by: string, emit: Emit) {
  const f = e.write(Fighter);
  const arena = world.entity('arena').read(Arena);
  const at = e.read(Transform2D);
  emit(FighterKilled, { fighter: e.id, by, x: at.x, y: at.y });
  f.hp = 0;
  f.deaths++;
  f.respawn = arena.respawnTicks;
  if (by && world.exists(`fighter-${by}`) && by !== f.owner) world.entity(`fighter-${by}`).write(Fighter).kills++;
  // Morto: fora do mapa, sem gravidade, invisível (as balas o ignoram pelo `respawn`).
  const t = e.write(Transform2D);
  t.x = f.spawn.x;
  t.y = -200;
  const body = e.write(RigidBody2D);
  body.velocity = { x: 0, y: 0 };
  body.gravityScale = 0;
  e.write(Sprite).alpha = 0;
}

/**
 * O foguete explode onde está: abre um buraco no cenário (a rocha fica) e fere quem estiver no raio.
 * `overlap` sem `by`: ninguém mira uma explosão, então não há lag compensation. Os tiles saem antes,
 * então a parede que a explosão derrubou não protege ninguém.
 */
export function explode(world: World, rocket: EntityRef, emit: Emit): void {
  const r = rocket.read(Rocket);
  const at = rocket.read(Transform2D);
  const tiles = destroyTiles(world.entity('arena-map'), { x: at.x, y: at.y, radius: r.radius }, emit);
  const hits = overlap(world, { at, radius: r.radius, filter: (e) => e.has(Fighter) && e.read(Fighter).respawn === 0 });
  let landed = 0;
  for (const h of hits) if (hurt(world, world.entity(h.entity), r.owner, r.damage, world.entity(h.entity).read(Transform2D).x - at.x, emit)) landed++;
  emit(RocketExploded, { rocket: rocket.id, owner: r.owner, x: at.x, y: at.y, radius: r.radius, tiles: tiles.length, hits: landed });
  world.despawn(rocket.id);
}
