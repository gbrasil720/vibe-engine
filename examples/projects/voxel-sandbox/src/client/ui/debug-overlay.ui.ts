/** CONCEITUAL. F3: fps, posição, chunks e tempo de malha. Lê métricas que o MCP também expõe. */
import { definePrefab } from '@vibe-engine/engine';
import { UiAnchor, UiText } from '@vibe-engine/engine/ui';

export const debugOverlay = definePrefab('debug-overlay', () => [
  UiAnchor({ corner: 'top-left', margin: 6 }),
  UiText({
    font: 'mono', size: 10,
    text: ({ metrics, world, resources }) => {
      const p = world.local().position3D();
      const v = resources.inspect('VoxelWorld');
      return [
        `fps ${metrics.fps.toFixed(0)}  tick ${metrics.tickMs.p95.toFixed(1)}ms p95`,
        `xyz ${p.x.toFixed(1)} ${p.y.toFixed(1)} ${p.z.toFixed(1)}`,
        `chunks ${v.loadedChunks}  sujos ${v.dirtyChunks}  editados ${v.editedChunks}`,
        `mesher ${metrics.get('mesher.ms').p95.toFixed(1)}ms p95`,
        `rede rtt ${metrics.net.rttMs.toFixed(0)}ms  correções ${metrics.net.corrections}`,
      ].join('\n');
    },
  }),
]);
