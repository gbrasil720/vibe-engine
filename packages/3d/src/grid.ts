/**
 * Mapa em texto (`defineMap` com `layers`) → BlockGrid (#111, 3D). Colunas = x,
 * camadas = y (de baixo para cima), linhas = z invertido: o texto se lê como vista
 * de cima com a câmera embaixo (primeira linha = longe, +z). Cada nome da legenda que vira
 * bloco recebe uma cor e se colide.
 */
import type { GridMap, MapCell } from '@vibe-engine/core';
import type { BlockGrid } from './components.ts';

export function blockGridFromMap(map: GridMap, opts: { cellSize?: number; blocks: Record<string, { color: string; collides?: boolean }> }): typeof BlockGrid.Type {
  const kinds = Object.keys(opts.blocks);
  const palette = kinds.map((k) => ({ color: opts.blocks[k]!.color, collides: opts.blocks[k]!.collides ?? true }));
  const cells = new Array<number>(map.width * map.height * map.depth).fill(-1);
  for (const cell of map.cells(kinds)) cells[cell.x + (map.height - 1 - cell.y) * map.width + cell.z * map.width * map.height] = kinds.indexOf(cell.kind);
  return { cellSize: opts.cellSize ?? 1, width: map.width, depth: map.height, height: map.depth, cells, palette, version: 0 };
}

/** Centro da célula do mapa em metros (coluna → x, camada → y, linha → z invertido). */
export function cellCenter3D(map: Pick<GridMap, 'height'>, cell: Pick<MapCell, 'x' | 'y' | 'z'>, size = 1): { x: number; y: number; z: number } {
  return { x: (cell.x + 0.5) * size, y: (cell.z + 0.5) * size, z: (map.height - 1 - cell.y + 0.5) * size };
}

/** y do centro de algo de altura `h` apoiado no fundo da célula (em pé no bloco de baixo). */
export function standingY3D(cell: Pick<MapCell, 'z'>, h: number, size = 1): number {
  return cell.z * size + h / 2;
}
