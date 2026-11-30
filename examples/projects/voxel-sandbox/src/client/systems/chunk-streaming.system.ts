/**
 * CONCEITUAL. Só cliente. Carrega chunks perto do SEU jogador, descarrega
 * os longe e manda os "sujos" para o worker de malha.
 *
 * O cliente gera o terreno localmente a partir do seed e aplica as edições
 * replicadas pelo servidor. Pela rede só passam edições, nunca chunks inteiros.
 *
 * Orçamento por tick: no máximo N chunks gerados e M enviados ao worker. Sem
 * isso, andar rápido trava o jogo. Os limites viram métricas no `vibe dev`
 * (painel Performance) e em `get_frame_metrics` no MCP.
 */
import { defineSystem } from '@vibe-engine/engine';
import { Transform3D, Mesh } from '@vibe-engine/engine/3d';
import { workers } from '@vibe-engine/engine/workers';
import { VoxelWorld } from '../../shared/resources/voxel-world.resource.ts';
import { ChunkMesh } from '../components/chunk-mesh.component.ts';
import { SIZE, chunkKey, toChunk } from '../../shared/world/chunk.ts';
import { borderOf } from '../meshing/border.ts';

const RENDER_DISTANCE = 6; // chunks
const GEN_PER_TICK = 4;
const MESH_PER_TICK = 6;

export const ChunkStreaming = defineSystem({
  id: 'world.chunk-streaming',
  stage: 'update',
  net: 'client',

  update({ local, world, resource, metrics }) {
    const voxels = resource(VoxelWorld);
    const me = local.entity;
    if (!me) return;
    const { x, y, z } = me.read(Transform3D).position;
    const center = toChunk(Math.floor(x), Math.floor(y), Math.floor(z));

    // 1. Gerar os que faltam, do mais perto para o mais longe.
    const wanted = spiral(center, RENDER_DISTANCE);
    let generated = 0;
    for (const c of wanted) {
      if (generated >= GEN_PER_TICK) break;
      if (!voxels.chunks.has(chunkKey(c.cx, c.cy, c.cz))) { voxels.load(c.cx, c.cy, c.cz); generated++; }
    }

    // 2. Descarregar os longe (o servidor guarda as edições; dá para regenerar).
    const keep = new Set(wanted.map((c) => chunkKey(c.cx, c.cy, c.cz)));
    for (const key of voxels.chunks.keys()) {
      if (keep.has(key)) continue;
      voxels.unload(key);
      world.despawn(`chunk:${key}`);
    }

    // 3. Mandar os sujos para o worker (fora da thread principal).
    let sent = 0;
    for (const key of voxels.dirty) {
      if (sent++ >= MESH_PER_TICK) break;
      const chunk = voxels.chunks.get(key);
      if (!chunk) { voxels.dirty.delete(key); continue; }
      voxels.dirty.delete(key);
      const id = `chunk:${key}`;
      const entity = world.ensure(id, () => [
        Transform3D({ position: { x: chunk.cx * SIZE, y: chunk.cy * SIZE, z: chunk.cz * SIZE } }),
        Mesh({ material: { texture: 'textures/blocks', alphaTest: 0.5 }, dynamic: true }),
        ChunkMesh({ key }),
      ]);
      entity.write(ChunkMesh).pending = true;

      const started = performance.now();
      workers.run('mesher', { chunk, border: borderOf(voxels, chunk) }).then((mesh) => {
        if (!world.exists(id)) return; // descarregado enquanto o worker trabalhava
        entity.write(Mesh).setBuffers(mesh);
        entity.write(ChunkMesh).faceCount = mesh.faceCount;
        entity.write(ChunkMesh).pending = false;
        // Métrica, não evento: o resultado chega fora do tick e não pode entrar no log determinístico.
        metrics.record('mesher.ms', performance.now() - started, { faces: mesh.faceCount });
      });
    }
  },
});

function spiral(c: { cx: number; cy: number; cz: number }, r: number) {
  const out: Array<{ cx: number; cy: number; cz: number; d: number }> = [];
  for (let dx = -r; dx <= r; dx++) for (let dz = -r; dz <= r; dz++) for (let dy = -2; dy <= 2; dy++) {
    const d = dx * dx + dz * dz;
    if (d <= r * r && c.cy + dy >= 0) out.push({ cx: c.cx + dx, cy: c.cy + dy, cz: c.cz + dz, d });
  }
  return out.sort((a, b) => a.d - b.d);
}
