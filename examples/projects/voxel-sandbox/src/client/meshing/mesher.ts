/**
 * CONCEITUAL (TS puro). Gera a malha de um chunk: só faces visíveis
 * (vizinho não opaco). Saída em typed arrays prontos para a GPU.
 *
 * Roda dentro do worker (workers/mesher.worker.ts), fora da thread principal.
 */
import { block, AIR } from '../../shared/world/block-types.ts';
import { SIZE, getLocal, type Chunk } from '../../shared/world/chunk.ts';

export interface ChunkMeshData {
  positions: Float32Array;
  normals: Float32Array;
  uvs: Float32Array;
  indices: Uint32Array;
  faceCount: number;
}

/** Vizinho pode estar em outro chunk: quem chama passa um lookup. */
export type NeighborLookup = (x: number, y: number, z: number) => number;

const FACES = [
  { n: [1, 0, 0], side: 'side', corners: [[1, 0, 0], [1, 1, 0], [1, 1, 1], [1, 0, 1]] },
  { n: [-1, 0, 0], side: 'side', corners: [[0, 0, 1], [0, 1, 1], [0, 1, 0], [0, 0, 0]] },
  { n: [0, 1, 0], side: 'top', corners: [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]] },
  { n: [0, -1, 0], side: 'bottom', corners: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]] },
  { n: [0, 0, 1], side: 'side', corners: [[1, 0, 1], [1, 1, 1], [0, 1, 1], [0, 0, 1]] },
  { n: [0, 0, -1], side: 'side', corners: [[0, 0, 0], [0, 1, 0], [1, 1, 0], [1, 0, 0]] },
] as const;

const ATLAS_TILES = 16; // atlas 16×16 tiles

// shortcut: uma quad por face visível. Greedy meshing reduz ~5-10× os vértices; fazer quando o teste de performance pedir.
export function buildChunkMesh(chunk: Chunk, neighbor: NeighborLookup): ChunkMeshData {
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], idx: number[] = [];
  let faces = 0;

  const at = (x: number, y: number, z: number) =>
    x >= 0 && x < SIZE && y >= 0 && y < SIZE && z >= 0 && z < SIZE ? getLocal(chunk, x, y, z) : neighbor(x, y, z);

  for (let y = 0; y < SIZE; y++) for (let z = 0; z < SIZE; z++) for (let x = 0; x < SIZE; x++) {
    const id = getLocal(chunk, x, y, z);
    if (id === AIR) continue;
    const self = block(id);

    for (const f of FACES) {
      const nid = at(x + f.n[0], y + f.n[1], z + f.n[2]);
      const other = block(nid);
      if (other.opaque || (nid === id && !self.opaque)) continue; // escondida, ou vidro com vidro

      const t = self.tiles![f.side];
      const u0 = (t % ATLAS_TILES) / ATLAS_TILES, v0 = Math.floor(t / ATLAS_TILES) / ATLAS_TILES, s = 1 / ATLAS_TILES;
      const base = faces * 4;
      for (const c of f.corners) { pos.push(x + c[0], y + c[1], z + c[2]); nor.push(...f.n); }
      uv.push(u0, v0 + s, u0, v0, u0 + s, v0, u0 + s, v0 + s);
      idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
      faces++;
    }
  }

  return {
    positions: new Float32Array(pos),
    normals: new Float32Array(nor),
    uvs: new Float32Array(uv),
    indices: new Uint32Array(idx),
    faceCount: faces,
  };
}
