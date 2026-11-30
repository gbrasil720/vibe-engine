/**
 * Entrada do browser (`pnpm dev`). O jogo está em `src/` e roda igual sem tela
 * (`pnpm vibe run`, `pnpm test`). A montagem do World é manual até o `vibe dev` (#27).
 */
import { World, assetUrls } from '@vibe-engine/core';
import { createPhysics3D } from '@vibe-engine/3d';
import { createRenderer3D } from '@vibe-engine/renderer-3d';
import { createUiOverlay, startGame } from '@vibe-engine/web';
import config from './vibe.config.ts';
import controls from './src/controls.input.ts';
import arena from './src/scenes/arena.scene.ts';

const world = new World({ seed: 1, tickRate: config.tickRate ?? 60, input: controls, scenes: { arena } });
const g = config.physics ? config.physics.gravity : undefined;
world.setPhysics(await createPhysics3D(g ? { gravity: { x: g[0], y: g[1], z: g[2] ?? 0 } } : {}));
await world.start(config.startScene!);

const { width = 960, height = 540, background } = config.render ?? {};
const parent = document.getElementById('game')!;
const assets = assetUrls(import.meta.glob('./assets/**/*.glb', { eager: true, query: '?url', import: 'default' }) as Record<string, string>);
const renderer = await createRenderer3D({ parent, width, height, assets, ...(background ? { background } : {}) });
const ui = createUiOverlay({ parent, world });

startGame(world, {
  expose: true,
  renderer: {
    beforeTick: (w) => renderer.beforeTick(w),
    render(w, alpha) {
      renderer.render(w, alpha);
      ui.render(w);
    },
  },
});
