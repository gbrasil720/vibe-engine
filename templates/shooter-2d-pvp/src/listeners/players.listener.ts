import { defineListener } from '@vibe-engine/core';
import { Collider2D, RigidBody2D, Sprite, Transform2D } from '@vibe-engine/2d';
import { NetPlayerJoined, NetPlayerLeft } from '@vibe-engine/net';
import { COLORS, Fighter } from '../components/fighter.component.ts';
import { Arena, Gun } from '../components/gun.component.ts';
import { spawnPoints } from '../level/build.ts';
import map from '../maps/arena.map.ts';

/** Entrou: ganha lutador + arma num ponto de nascimento e uma cor. Saiu: some. (Roda no servidor; o cliente vê pelo snapshot.) */
export const Players = defineListener('arena.players', (on) => {
  on(NetPlayerJoined, ({ player }, { world }) => {
    const n = Number(player.slice(1)) - 1 || 0;
    const points = spawnPoints(map);
    const at = points[n % points.length]!;
    const color = COLORS[n % COLORS.length]!;
    world.spawn(`fighter-${player}`, [
      Transform2D(at),
      Sprite({ asset: 'sprites/characters', animation: `${color}-idle`, layer: 3 }),
      RigidBody2D({ ccd: true, lockRotation: true, gravityScale: world.entity('arena').read(Arena).gravityScale }),
      Collider2D.box({ width: 14, height: 18, offset: { x: 0, y: 3 }, friction: 0 }),
      Fighter({ owner: player, color, spawn: at, invulnerable: 90 }),
    ]);
    world.spawn(`gun-${player}`, [Transform2D(at), Sprite({ asset: 'sprites/pistol', layer: 4, anchor: { x: 0.25, y: 0.5 } }), Gun({ owner: player })]);
  });
  on(NetPlayerLeft, ({ player }, { world }) => {
    if (world.exists(`fighter-${player}`)) world.despawn(`fighter-${player}`);
    if (world.exists(`gun-${player}`)) world.despawn(`gun-${player}`);
  });
});
