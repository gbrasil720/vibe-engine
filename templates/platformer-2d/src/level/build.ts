/**
 * Monta uma fase a partir do mapa (`src/maps/*.map.ts`, `defineMap` da engine).
 * Chão, plataformas e decoração viram um `Tilemap` (autotile pelos vizinhos);
 * moedas, espinhos, inimigos, bandeira e player viram entidades.
 */
import type { GridMap, SceneSetupContext } from '@vibe-engine/core';
import { Camera2D, Collider2D, RigidBody2D, Sprite, SpriteShader, Tilemap, Transform2D, autotile, cellCenter, edges, standingY, tilemapFromGrid } from '@vibe-engine/2d';
import { Player } from '../components/player.component.ts';
import { Enemy } from '../components/enemy.component.ts';
import { Coin, Goal, Hazard } from '../components/pickup.component.ts';
import { Level } from '../components/level.component.ts';
import { Gun } from '../components/gun.component.ts';
import { banner, hud } from '../ui/hud.ui.ts';
import { pauseMenu } from '../ui/pause-menu.ui.ts';

export const TILE = 18;
/** Quanto o inimigo anda para cada lado a partir de onde nasceu, no máximo (em tiles). */
const PATROL_RANGE = 4;
const SOLID = ['ground', 'plank'];

export interface LevelParams {
  lives: number;
  coins: number;
}

export function buildLevel({ spawn }: SceneSetupContext, map: GridMap, level: number, params: Partial<LevelParams> = {}): void {
  // Frames da folha `sprites/tiles` (Kenney Pixel Platformer, 18 px).
  spawn('level-map', [Transform2D({ x: 0, y: 0 }), Tilemap(tilemapFromGrid(map, {
    tileset: 'sprites/tiles',
    tileWidth: TILE,
    layers: {
      ground: {
        match: 'ground', collides: true,
        tiles: autotile({
          alone: { single: 0, left: 1, mid: 2, right: 3 }, // chão de uma linha só
          top: { single: 20, left: 21, mid: 22, right: 23 }, // grama com terra embaixo
          middle: { single: 120, left: 121, mid: 122, right: 123 },
          bottom: { single: 140, left: 141, mid: 142, right: 143 },
        }),
      },
      planks: { match: 'plank', collides: true, tiles: edges({ single: 47, left: 48, mid: 49, right: 50 }) },
      decor: { match: ['grass', 'bush', 'tree', 'mushroom'], tiles: { grass: 124, bush: 125, tree: 126, mushroom: 128 } },
    },
  }))]);

  map.cells('coin').forEach((cell, i) => {
    spawn(`coin-${i + 1}`, [Transform2D(cellCenter(cell, TILE)), Sprite({ asset: 'sprites/tiles', animation: 'coin', layer: 1 }), Collider2D.circle({ radius: 6, trigger: true }), Coin()]);
  });
  for (const cell of map.cells('spikes')) {
    spawn(`spikes-${cell.y}-${cell.x}`, [Transform2D(cellCenter(cell, TILE)), Sprite({ asset: 'sprites/tiles', frame: 68, layer: 1 }), Collider2D.box({ width: 14, height: 6, offset: { x: 0, y: 5 }, trigger: true }), Hazard()]);
  }
  for (const cell of map.cells('flag')) {
    spawn('goal', [Transform2D(cellCenter(cell, TILE)), Sprite({ asset: 'sprites/tiles', animation: 'flag', layer: 1 }), Collider2D.box({ width: 8, height: 18, trigger: true }), Goal()]);
  }
  map.cells('enemy').forEach((cell, i) => {
    // Patrulha o trecho de chão embaixo, sem atravessar parede nem sair da borda.
    let lo = cell.x;
    let hi = cell.x;
    while (lo > cell.x - PATROL_RANGE && map.is(lo - 1, cell.y + 1, SOLID) && !map.is(lo - 1, cell.y, SOLID)) lo--;
    while (hi < cell.x + PATROL_RANGE && map.is(hi + 1, cell.y + 1, SOLID) && !map.is(hi + 1, cell.y, SOLID)) hi++;
    spawn(`enemy-${i + 1}`, [
      Transform2D({ x: cellCenter(cell, TILE).x, y: standingY(cell, TILE, 24) }),
      Sprite({ asset: 'sprites/characters', animation: 'enemy-walk', layer: 2 }),
      SpriteShader({ shader: 'flash' }), // clarão ao levar tiro: enemy.patrol escreve uniforms.amount
      RigidBody2D({ type: 'kinematic' }),
      Collider2D.box({ width: 16, height: 12, offset: { x: 0, y: 6 }, trigger: true }),
      Enemy({ left: lo * TILE + 8, right: (hi + 1) * TILE - 8 }),
    ]);
  });

  const start = map.cells('player')[0]!; // `exactly: { P: 1 }` garante um
  const spawnAt = { x: cellCenter(start, TILE).x, y: standingY(start, TILE, 24) };
  spawn('player', [
    Transform2D(spawnAt),
    Sprite({ asset: 'sprites/characters', animation: 'player-idle', layer: 3 }),
    SpriteShader({ shader: 'flash' }), // clarão de dano: player.damage escreve uniforms.amount
    RigidBody2D({ ccd: true }),
    // A bolha do capacete fica fora da caixa: colide o corpo, não o vidro.
    Collider2D.box({ width: 14, height: 18, offset: { x: 0, y: 3 }, friction: 0 }),
    Player({ spawn: spawnAt, lives: params.lives ?? 3, coins: params.coins ?? 0 }),
  ]);
  spawn('gun', [Transform2D(spawnAt), Sprite({ asset: 'sprites/pistol', layer: 4, anchor: { x: 0.25, y: 0.5 } }), Gun({ owner: 'player' })]);
  const size = { width: map.width * TILE, height: map.height * TILE };
  spawn('level', [Level({ number: level, ...size, coinsTotal: map.cells('coin').length })]);
  spawn('camera', [Camera2D({ follow: 'player', zoom: 3, deadzone: { x: 12, y: 24 }, smoothing: 0.12, lookahead: { x: 28, y: 0 }, bounds: { x: 0, y: 0, ...size } })]);
  spawn('hud', hud());
  spawn('banner', banner());
  spawn('pause-menu', pauseMenu(), { hidden: true });
}
