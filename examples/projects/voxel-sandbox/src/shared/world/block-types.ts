/**
 * CONCEITUAL. Tabela de blocos. Arquivo sem sufixo = módulo TS comum
 * (dados/lógica pura), sem dependência da engine. Testável isolado.
 *
 * O id numérico é o que vai no Uint8Array do chunk e no save. Nunca
 * reaproveite um id removido: saves antigos apontariam para o bloco errado.
 */
export type BlockId = number;

export interface BlockType {
  id: BlockId;
  name: string;
  solid: boolean; // colide com o player
  opaque: boolean; // esconde a face do vizinho (mesher)
  breakTicks: number; // ticks segurando "break" (20 ticks = 1 s); Infinity = inquebrável
  tiles?: { top: number; side: number; bottom: number }; // índice no atlas textures/blocks
  drops?: BlockId; // padrão: ele mesmo
}

const tile = (all: number) => ({ top: all, side: all, bottom: all });

export const BLOCKS = [
  { id: 0, name: 'air', solid: false, opaque: false, breakTicks: 0 },
  { id: 1, name: 'grass', solid: true, opaque: true, breakTicks: 12, tiles: { top: 0, side: 1, bottom: 2 }, drops: 2 },
  { id: 2, name: 'dirt', solid: true, opaque: true, breakTicks: 10, tiles: tile(2) },
  { id: 3, name: 'stone', solid: true, opaque: true, breakTicks: 30, tiles: tile(3) },
  { id: 4, name: 'sand', solid: true, opaque: true, breakTicks: 10, tiles: tile(4) },
  { id: 5, name: 'log', solid: true, opaque: true, breakTicks: 40, tiles: { top: 6, side: 5, bottom: 6 } },
  { id: 6, name: 'leaves', solid: true, opaque: false, breakTicks: 4, tiles: tile(7) },
  { id: 7, name: 'water', solid: false, opaque: false, breakTicks: Infinity, tiles: tile(8) },
  { id: 8, name: 'planks', solid: true, opaque: true, breakTicks: 30, tiles: tile(9) },
  { id: 9, name: 'glass', solid: true, opaque: false, breakTicks: 6, tiles: tile(10) },
  { id: 10, name: 'bedrock', solid: true, opaque: true, breakTicks: Infinity, tiles: tile(11) },
] as const satisfies readonly BlockType[];

export const AIR = 0, GRASS = 1, DIRT = 2, STONE = 3, SAND = 4, LOG = 5, LEAVES = 6, WATER = 7, GLASS = 9, BEDROCK = 10;

export const block = (id: BlockId): BlockType => BLOCKS[id] ?? BLOCKS[0];
