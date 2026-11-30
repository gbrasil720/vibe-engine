/** CONCEITUAL. F3: fps, posição, chunks e tempo de malha. Lê métricas que o MCP também expõe. */
import { definePrefab } from '@vibe-engine/engine';
import { UiAnchor, UiText } from '@vibe-engine/engine/ui';
import { Transform3D } from '@vibe-engine/engine/3d';
import { VoxelWorld } from '../../shared/resources/voxel-world.resource.ts';

export const debugOverlay = definePrefab('debug-overlay', () => [
  UiAnchor({ corner: 'top-left', margin: 6 }),
  UiText({
    font: 'mono', size: 10,
    // Mesmo contexto (somente leitura) de um system.
    text: ({ metrics, local, resource }) => {
      if (!local.entity) return '';
      const p = local.entity.read(Transform3D).position;
      const v = resource(VoxelWorld);
      return [
        `fps ${metrics.fps.toFixed(0)}  tick ${metrics.tickMs.p95.toFixed(1)}ms p95`,
        `xyz ${p.x.toFixed(1)} ${p.y.toFixed(1)} ${p.z.toFixed(1)}`,
        `chunks ${v.chunks.size}  sujos ${v.dirty.size}`,
        `mesher ${metrics.get('mesher.ms').p95.toFixed(1)}ms p95`,
        `rede rtt ${metrics.net.rttMs.toFixed(0)}ms  correções ${metrics.net.corrections}`,
      ].join('\n');
    },
  }),
]);
