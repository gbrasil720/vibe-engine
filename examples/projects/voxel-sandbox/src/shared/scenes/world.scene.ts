/**
 * CONCEITUAL. Cena shared: só o que é igual para todos (céu, luz).
 * - Jogadores: criados pela room (servidor) e replicados.
 * - Mundo de blocos: resource criado pela room; o cliente recebe seed + edições.
 * - Câmera, UI e malhas: só no cliente (client/world.client.ts).
 */
import { defineScene } from '@vibe-engine/engine';
import { DirectionalLight, AmbientLight, Sky } from '@vibe-engine/engine/3d';

export default defineScene({
  setup({ spawn }) {
    spawn('sky', [Sky({ preset: 'overcast-light' })]);
    spawn('sun', [DirectionalLight({ direction: { x: -0.3, y: -1, z: -0.2 }, intensity: 1.1 })]);
    spawn('ambient', [AmbientLight({ intensity: 0.5 })]);
  },
});
