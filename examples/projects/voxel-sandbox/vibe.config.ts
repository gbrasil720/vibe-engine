/** CONCEITUAL: @vibe-engine/engine ainda não existe. Exemplo de DX. */
import { defineConfig } from '@vibe-engine/engine/config';

export default defineConfig({
  name: 'voxel-sandbox',
  dimension: '3d',
  tickRate: 20, // simulação de mundo não precisa de 60; render continua a 60+ fps com interpolação
  startScene: 'main-menu',
  input: './src/shared/controls.input.ts',

  render: {
    background: '#dfe6ea',
    fog: { color: '#dfe6ea', near: 48, far: 96 },
    antialias: false,
  },

  // Sem física genérica: colisão contra a grade de voxels é escrita pelo jogo
  // (src/shared/world/voxel-collision.ts). Ver README.
  physics: { engine: 'none' },

  multiplayer: {
    room: './src/server/world.room.ts',
    client: './src/client/world.client.ts',
    // A build falha se client importar server (ou o contrário). shared roda nos dois.
    boundaries: { client: 'src/client', server: 'src/server', shared: 'src/shared' },
    protocolVersion: 1,
    // Single-player = servidor local no próprio browser (worker), mesmo código do dedicado.
    localServer: true,
  },

  workers: {
    mesher: { entry: './src/client/workers/mesher.worker.ts', pool: 'auto' }, // auto = núcleos - 1
  },

  agent: {
    capabilities: ['read', 'write:src', 'write:tests', 'run', 'test', 'build:web', 'build:server'],
  },
});
