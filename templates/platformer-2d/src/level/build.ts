/**
 * Monta uma fase a partir de um mapa ASCII. É código comum (sem sufixo): as
 * cenas chamam no `setup`. Tilemap de verdade (Tiled/LDtk) chega com a #60.
 *
 *   #  chão (grama no topo, terra embaixo)    =  plataforma de madeira
 *   P  player                                  o  moeda
 *   e  inimigo (patrulha o chão embaixo dele)  ^  espinhos
 *   F  bandeira (fim da fase)                  g b t m  decoração
 */
import type { SceneSetupContext } from '@vibe-engine/core';
import { Camera2D, Collider2D, RigidBody2D, Sprite, Transform2D } from '@vibe-engine/2d';
import { Player } from '../components/player.component.ts';
import { Enemy } from '../components/enemy.component.ts';
import { Coin, Goal, Hazard } from '../components/pickup.component.ts';
import { Level } from '../components/level.component.ts';
import { Flipbook } from '../components/flipbook.component.ts';
import { Gun } from '../components/gun.component.ts';

export const TILE = 18;
/** Quanto o inimigo anda para cada lado a partir de onde nasceu, no máximo (em tiles). */
const PATROL_RANGE = 4;
const DECOR: Record<string, string> = { g: 'sprites/decor-grass', b: 'sprites/decor-bush', t: 'sprites/decor-tree', m: 'sprites/decor-mushroom' };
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

  // Física: uma caixa por trecho horizontal contínuo (sem emendas para o player enganchar).
  map.forEach((row, r) => {
    for (let c = 0; c < width; c++) {
      if (!solid(c, r)) continue;
      const start = c;
      while (solid(c + 1, r)) c++;
      const n = c - start + 1;
      spawn(`solid-${r}-${start}`, [Transform2D({ x: (start + n / 2) * TILE, y: r * TILE + TILE / 2 }), Collider2D.box({ width: n * TILE, height: TILE })]);
    }
  });

  let coins = 0;
  let enemies = 0;
  let player: { x: number; y: number } | null = null;
  map.forEach((row, r) => [...row].forEach((ch, c) => {
    const p = center(c, r);
    const tile = (asset: string, layer = 0) => spawn(`tile-${r}-${c}`, [Transform2D(p), Sprite({ asset, layer })]);
    switch (ch) {
      case '#': {
        const left = at(c - 1, r) === '#';
        const right = at(c + 1, r) === '#';
        const edge = left && right ? 'mid' : left ? 'right' : right ? 'left' : 'single';
        tile(`sprites/${at(c, r - 1) === '#' ? 'dirt' : 'grass'}-${edge}`);
        break;
      }
      case '=': {
        const left = at(c - 1, r) === '=';
        const right = at(c + 1, r) === '=';
        tile(`sprites/plank-${left && right ? 'mid' : left ? 'right' : right ? 'left' : 'single'}`);
        break;
      }
      case 'o':
        coins++;
        spawn(`coin-${coins}`, [Transform2D(p), Sprite({ asset: 'sprites/coin', layer: 1 }), Flipbook({ frames: ['sprites/coin', 'sprites/coin', 'sprites/coin', 'sprites/coin-side'], ticksPerFrame: 8 }), Collider2D.circle({ radius: 6, trigger: true }), Coin()]);
        break;
      case '^':
        spawn(`spikes-${r}-${c}`, [Transform2D(p), Sprite({ asset: 'sprites/spikes', layer: 1 }), Collider2D.box({ width: 14, height: 6, offset: { x: 0, y: 5 }, trigger: true }), Hazard()]);
        break;
      case 'F':
        spawn('goal', [Transform2D(p), Sprite({ asset: 'sprites/flag-1', layer: 1 }), Flipbook({ frames: ['sprites/flag-1', 'sprites/flag-2'], ticksPerFrame: 15 }), Collider2D.box({ width: 8, height: 18, trigger: true }), Goal()]);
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
          Sprite({ asset: 'sprites/enemy-1', layer: 2 }),
          Flipbook({ frames: ['sprites/enemy-1', 'sprites/enemy-2'], ticksPerFrame: 10 }),
          RigidBody2D({ type: 'kinematic' }),
          Collider2D.box({ width: 16, height: 12, offset: { x: 0, y: 6 }, trigger: true }),
          Enemy({ left: lo * TILE + 8, right: (hi + 1) * TILE - 8 }),
        ]);
        break;
      }
      case 'P':
        player = { x: p.x, y: standing(r, 24) };
        break;
      default:
        if (DECOR[ch]) tile(DECOR[ch]!, 0);
    }
  }));

  if (!player) throw new Error("map has no player 'P'");
  const spawnAt: { x: number; y: number } = player;
  spawn('player', [
    Transform2D(spawnAt),
    Sprite({ asset: 'sprites/player-idle', layer: 3 }),
    RigidBody2D({ ccd: true }),
    // A bolha do capacete fica fora da caixa: colide o corpo, não o vidro.
    Collider2D.box({ width: 14, height: 18, offset: { x: 0, y: 3 }, friction: 0 }),
    Player({ spawn: spawnAt, lives: params.lives ?? 3, coins: params.coins ?? 0 }),
  ]);
  spawn('gun', [Transform2D(spawnAt), Sprite({ asset: 'sprites/pistol', layer: 4, anchor: { x: 0.25, y: 0.5 } }), Gun({ owner: 'player' })]);
  spawn('level', [Level({ number: level, width: width * TILE, height: map.length * TILE, coinsTotal: coins })]);
  spawn('camera', [Camera2D({ follow: 'player', zoom: 3, bounds: { x: 0, y: 0, width: width * TILE, height: map.length * TILE } })]);
}
