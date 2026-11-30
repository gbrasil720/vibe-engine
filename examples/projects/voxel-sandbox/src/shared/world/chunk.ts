/**
 * CONCEITUAL (mas é TS puro, sem engine). Chunk cúbico de 16³ blocos num
 * Uint8Array: 4 KB por chunk, copiável para workers sem serialização.
 */
import type { BlockId } from './block-types.ts';

export const SIZE = 16;
export const VOLUME = SIZE * SIZE * SIZE;

export interface Chunk {
  cx: number;
  cy: number;
  cz: number;
  blocks: Uint8Array;
}

export const createChunk = (cx: number, cy: number, cz: number): Chunk => ({ cx, cy, cz, blocks: new Uint8Array(VOLUME) });

/** Ordem y → z → x: colunas verticais ficam contíguas (bom para o gerador). */
export const index = (x: number, y: number, z: number) => x + SIZE * (z + SIZE * y);

export const getLocal = (c: Chunk, x: number, y: number, z: number): BlockId => c.blocks[index(x, y, z)] ?? 0;
export const setLocal = (c: Chunk, x: number, y: number, z: number, id: BlockId) => { c.blocks[index(x, y, z)] = id; };

export const chunkKey = (cx: number, cy: number, cz: number) => `${cx},${cy},${cz}`;

/** Coordenada de mundo → chunk + posição local. Funciona com negativos. */
export function toChunk(wx: number, wy: number, wz: number) {
  const cx = Math.floor(wx / SIZE), cy = Math.floor(wy / SIZE), cz = Math.floor(wz / SIZE);
  return { cx, cy, cz, x: wx - cx * SIZE, y: wy - cy * SIZE, z: wz - cz * SIZE };
}
