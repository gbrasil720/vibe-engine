/**
 * CONCEITUAL. Orçamento de performance como teste. Falha no CI se uma
 * mudança deixar geração ou malha mais lentas que o limite.
 * Valores são placeholders: calibrar na máquina de CI antes de valer.
 */
import { perfTest, expect } from '@vibe-engine/engine/test';
import { createTerrain } from '../src/shared/world/terrain.ts';
import { buildChunkMesh } from '../src/client/meshing/mesher.ts';
import { AIR } from '../src/shared/world/block-types.ts';

perfTest('generate 64 chunks', { runs: 5, warmup: 1 }, () => {
  const t = createTerrain(1);
  for (let i = 0; i < 64; i++) t.generate(i % 8, 2, Math.floor(i / 8));
}, (r) => expect(r.p95Ms).toBeLessThan(120));

perfTest('mesh one surface chunk', { runs: 20, warmup: 3 }, () => {
  buildChunkMesh(createTerrain(1).generate(0, 2, 0), () => AIR);
}, (r) => expect(r.p95Ms).toBeLessThan(8));

perfTest.session('walking 30 s keeps tick under budget', { scene: 'world', inputs: 'tests/fixtures/walk-30s.inputs.json' },
  (r) => {
    expect(r.metrics.tickMs.p95).toBeLessThan(10); // 20 ticks/s = 50 ms por tick; sobra para render
    expect(r.metrics.get('mesher.ms').p95).toBeLessThan(15);
  });
