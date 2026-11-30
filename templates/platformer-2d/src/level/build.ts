/**
 * Monta uma fase a partir de um mapa ASCII. É código comum (sem sufixo): as
 * cenas chamam no `setup`. Chão, plataformas e decoração viram um `Tilemap`
 * (uma entidade); o resto vira entidades. Para usar o Tiled: `tilemapFromTiled`.
 *
 *   #  chão (grama no topo, terra embaixo)    =  plataforma de madeira
 *   P  player                                  o  moeda
 *   e  inimigo (patrulha o chão embaixo dele)  ^  espinhos
 *   F  bandeira (fim da fase)                  g b t m  decoração
 */
import type { SceneSetupContext } from '@vibe-engine/core';
import { Camera2D, Collider2D, RigidBody2D, Sprite, Tilemap, Transform2D } from '@vibe-engine/2d';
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
/** Frames da folha `sprites/tiles` (Kenney Pixel Platformer, 18 px). */
const TILES = {
  grass: { single: 0, left: 1, mid: 2, right: 3 }, // chão de uma linha só (borda embaixo)
  grassTop: { single: 20, left: 21, mid: 22, right: 23 }, // grama com terra embaixo
  dirt: { single: 120, left: 121, mid: 122, right: 123 }, // terra com mais terra embaixo
  dirtBottom: { single: 140, left: 141, mid: 142, right: 143 }, // última linha (borda embaixo)
  plank: { single: 47, left: 48, mid: 49, right: 50 },
  spikes: 68,
};
const DECOR: Record<string, number> = { g: 124, b: 125, t: 126, m: 128 };
const LEGEND = new Set(['.', '#', '=', 'P', 'o', 'e', '^', 'F', ...Object.keys(DECOR)]);

export interface LevelParams {
  lives: number;
  coins: number;
}

export function buildLevel({ spawn }: SceneSetupContext, map: readonly string[], level: number, params: Partial<LevelParams> = {}): void {
  const width = map[0]!.length;
  const at = (c: number, r: number) => map[r]?.[c] ?? '.';
  const solid = (c: number, r: number) => at(c, r) === '#' || at(c, r) === '=';
  const center = (c: number, r: number) => ({ x: c * TILE + TILE / 2, y: r * TILE + TILE / 2 });
  /** y do centro de um sprite de altura `h` apoiado no fundo da célula. */
  const standing = (r: number, h: number) => (r + 1) * TILE - h / 2;

  map.forEach((row, r) => {
    if (row.length !== width) throw new Error(`map row ${r} has ${row.length} columns, expected ${width}`);
    [...row].forEach((ch, c) => {
      if (!LEGEND.has(ch)) throw new Error(`map row ${r} col ${c}: unknown tile '${ch}'`);
      if ('Pe^F'.includes(ch) && !solid(c, r + 1)) throw new Error(`map row ${r} col ${c}: '${ch}' needs ground below it`);
    });
  });

  // O cenário inteiro é um Tilemap: a física junta os trechos sólidos e o renderer desenha a grade.
  const ground: number[] = [];
  const decor: number[] = [];
  const edge = (c: number, r: number, ch: string) => {
    const left = at(c - 1, r) === ch;
    const right = at(c + 1, r) === ch;
    return left && right ? 'mid' : left ? 'right' : right ? 'left' : 'single';
  };
  map.forEach((row, r) => [...row].forEach((ch, c) => {
    const above = at(c, r - 1) === '#';
    const below = at(c, r + 1) === '#';
    const kind = above ? (below ? 'dirt' : 'dirtBottom') : below ? 'grassTop' : 'grass';
    ground.push(ch === '#' ? TILES[kind][edge(c, r, '#')] : ch === '=' ? TILES.plank[edge(c, r, '=')] : -1);
    decor.push(DECOR[ch] ?? -1);
  }));
  spawn('level-map', [Transform2D({ x: 0, y: 0 }), Tilemap({
    tileset: 'sprites/tiles', tileWidth: TILE, tileHeight: TILE, width, height: map.length,
    layers: [{ name: 'ground', tiles: ground, collides: true, z: 0 }, { name: 'decor', tiles: decor, collides: false, z: 0 }],
  })]);

  let coins = 0;
  let enemies = 0;
  let player: { x: number; y: number } | null = null;
  map.forEach((row, r) => [...row].forEach((ch, c) => {
    const p = center(c, r);
    switch (ch) {
      case 'o':
        coins++;
        spawn(`coin-${coins}`, [Transform2D(p), Sprite({ asset: 'sprites/tiles', animation: 'coin', layer: 1 }), Collider2D.circle({ radius: 6, trigger: true }), Coin()]);
        break;
      case '^':
        spawn(`spikes-${r}-${c}`, [Transform2D(p), Sprite({ asset: 'sprites/tiles', frame: TILES.spikes, layer: 1 }), Collider2D.box({ width: 14, height: 6, offset: { x: 0, y: 5 }, trigger: true }), Hazard()]);
        break;
      case 'F':
        spawn('goal', [Transform2D(p), Sprite({ asset: 'sprites/tiles', animation: 'flag', layer: 1 }), Collider2D.box({ width: 8, height: 18, trigger: true }), Goal()]);
        break;
      case 'e': {
        enemies++;
        // Patrulha o trecho de chão embaixo, sem atravessar parede nem sair da borda.
        let lo = c;
        let hi = c;
        while (lo > c - PATROL_RANGE && solid(lo - 1, r + 1) && !solid(lo - 1, r)) lo--;
        while (hi < c + PATROL_RANGE && solid(hi + 1, r + 1) && !solid(hi + 1, r)) hi++;
        spawn(`enemy-${enemies}`, [
          Transform2D({ x: p.x, y: standing(r, 24) }),
          Sprite({ asset: 'sprites/characters', animation: 'enemy-walk', layer: 2 }),
          RigidBody2D({ type: 'kinematic' }),
          Collider2D.box({ width: 16, height: 12, offset: { x: 0, y: 6 }, trigger: true }),
          Enemy({ left: lo * TILE + 8, right: (hi + 1) * TILE - 8 }),
        ]);
        break;
      }
      case 'P':
        player = { x: p.x, y: standing(r, 24) };
        break;
    }
  }));

  if (!player) throw new Error("map has no player 'P'");
  const spawnAt: { x: number; y: number } = player;
  spawn('player', [
    Transform2D(spawnAt),
    Sprite({ asset: 'sprites/characters', animation: 'player-idle', layer: 3 }),
    RigidBody2D({ ccd: true }),
    // A bolha do capacete fica fora da caixa: colide o corpo, não o vidro.
    Collider2D.box({ width: 14, height: 18, offset: { x: 0, y: 3 }, friction: 0 }),
    Player({ spawn: spawnAt, lives: params.lives ?? 3, coins: params.coins ?? 0 }),
  ]);
  spawn('gun', [Transform2D(spawnAt), Sprite({ asset: 'sprites/pistol', layer: 4, anchor: { x: 0.25, y: 0.5 } }), Gun({ owner: 'player' })]);
  spawn('level', [Level({ number: level, width: width * TILE, height: map.length * TILE, coinsTotal: coins })]);
  spawn('camera', [Camera2D({ follow: 'player', zoom: 3, deadzone: { x: 12, y: 24 }, smoothing: 0.12, lookahead: { x: 28, y: 0 }, bounds: { x: 0, y: 0, width: width * TILE, height: map.length * TILE } })]);
  spawn('hud', hud());
  spawn('banner', banner());
  spawn('pause-menu', pauseMenu(), { hidden: true });
}
