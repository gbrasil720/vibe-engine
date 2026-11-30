/** CONCEITUAL (TS puro). Copia a casca de 1 bloco ao redor do chunk para o worker. */
import { SIZE, type Chunk } from '../../shared/world/chunk.ts';

export function borderOf(voxels: { get(x: number, y: number, z: number): number }, chunk: Chunk): Uint8Array {
  const B = SIZE + 2;
  const out = new Uint8Array(B * B * B);
  const ox = chunk.cx * SIZE, oy = chunk.cy * SIZE, oz = chunk.cz * SIZE;
  for (let y = -1; y <= SIZE; y++) for (let z = -1; z <= SIZE; z++) for (let x = -1; x <= SIZE; x++) {
    const inside = x >= 0 && x < SIZE && y >= 0 && y < SIZE && z >= 0 && z < SIZE;
    if (!inside) out[(x + 1) + B * ((z + 1) + B * (y + 1))] = voxels.get(ox + x, oy + y, oz + z);
  }
  return out;
}
