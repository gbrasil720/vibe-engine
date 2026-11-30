/**
 * CONCEITUAL. `*.worker.ts` = código que roda em outra thread (Web Worker no
 * browser, worker_threads no Node). A engine cuida do pool, da fila e de
 * transferir typed arrays sem cópia.
 *
 * Meshing é só visual: o resultado nunca altera a simulação. Por isso pode
 * ser assíncrono sem quebrar determinismo, testes ou replay.
 */
import { defineWorker } from '@vibe-engine/engine/workers';
import { buildChunkMesh } from '../meshing/mesher.ts';
import { SIZE, type Chunk } from '../../shared/world/chunk.ts';

export default defineWorker('mesher', (input: { chunk: Chunk; border: Uint8Array }) => {
  // `border` = camada de 1 bloco dos 6 vizinhos (18³ − 16³), montada pela thread principal.
  const B = SIZE + 2;
  const neighbor = (x: number, y: number, z: number) => input.border[(x + 1) + B * ((z + 1) + B * (y + 1))] ?? 0;
  const mesh = buildChunkMesh(input.chunk, neighbor);
  return { result: mesh, transfer: [mesh.positions.buffer, mesh.normals.buffer, mesh.uvs.buffer, mesh.indices.buffer] };
});
