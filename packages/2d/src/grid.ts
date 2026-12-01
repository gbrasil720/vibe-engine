/**
 * Mapa em texto (`defineMap`) → Tilemap (#111). Cada camada do Tilemap diz quais
 * caracteres/nomes pega e como escolher o frame: fixo, por nome, ou autotile
 * pelos vizinhos (`edges`, `autotile`).
 */
import type { GridMap, MapCell, Match } from '@vibe-engine/core';
import type { Tilemap } from './components.ts';

type Neighbors = { left: boolean; right: boolean; up: boolean; down: boolean };
export type TileChooser = number | Record<string, number> | ((cell: MapCell, n: Neighbors) => number);
export interface EdgeSet { single: number; left: number; mid: number; right: number }

/** Frame pela borda horizontal: sozinho, começo, meio ou fim de um trecho. */
export function edges(set: EdgeSet): (cell: MapCell, n: Neighbors) => number {
  return (_c, n) => (n.left && n.right ? set.mid : n.left ? set.right : n.right ? set.left : set.single);
}

/**
 * Autotile de chão: escolhe a linha pelo vizinho de cima/baixo e a coluna pela borda.
 * `alone`: nada em cima nem embaixo; `top`: algo embaixo; `middle`: em cima e embaixo; `bottom`: algo em cima.
 */
export function autotile(sets: { alone: EdgeSet; top: EdgeSet; middle: EdgeSet; bottom: EdgeSet }): (cell: MapCell, n: Neighbors) => number {
  return (c, n) => edges(n.up ? (n.down ? sets.middle : sets.bottom) : n.down ? sets.top : sets.alone)(c, n);
}

export function tilemapFromGrid(map: GridMap, opts: {
  tileset: string;
  tileWidth: number;
  tileHeight?: number;
  /** Camada do mapa (3D usa várias; o Tilemap é 2D). */
  z?: number;
  /** `indestructible`: `destroyTiles` não remove os tiles desta camada (rocha, borda do mapa). */
  layers: Record<string, { match: Match; tiles: TileChooser; collides?: boolean; z?: number; indestructible?: boolean }>;
}): typeof Tilemap.Type {
  const z = opts.z ?? 0;
  const layers = Object.entries(opts.layers).map(([name, spec], order) => {
    const tiles = new Array<number>(map.width * map.height).fill(-1);
    for (const cell of map.cells(spec.match)) {
      if (cell.z !== z) continue;
      const n = map.neighbors(cell.x, cell.y, spec.match, z);
      const t = spec.tiles;
      const frame = typeof t === 'number' ? t : typeof t === 'function' ? t(cell, n) : t[cell.kind] ?? t[cell.char];
      if (frame === undefined) throw new Error(`tilemapFromGrid: layer '${name}' has no tile for '${cell.char}' (${cell.kind}) at row ${cell.y} col ${cell.x}`);
      tiles[cell.y * map.width + cell.x] = frame;
    }
    return { name, tiles, collides: spec.collides ?? false, z: spec.z ?? order };
  });
  return { tileset: opts.tileset, tileWidth: opts.tileWidth, tileHeight: opts.tileHeight ?? opts.tileWidth, width: map.width, height: map.height, layers, version: 0, indestructible: Object.entries(opts.layers).filter(([, l]) => l.indestructible).map(([name]) => name) };
}

/** Centro da célula em px. */
export function cellCenter(cell: { x: number; y: number }, tile: number): { x: number; y: number } {
  return { x: cell.x * tile + tile / 2, y: cell.y * tile + tile / 2 };
}

/** y do centro de algo de altura `h` apoiado no fundo da célula (em pé no chão de baixo). */
export function standingY(cell: { y: number }, tile: number, h: number): number {
  return (cell.y + 1) * tile - h / 2;
}
