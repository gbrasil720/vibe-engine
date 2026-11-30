/**
 * Entrada do browser (`pnpm dev`). O jogo está em `src/` (arquivos por sufixo) e
 * `vibe.config.ts`, e roda igual sem tela (`pnpm vibe run`, `pnpm test`). Aqui a
 * montagem do World é manual; o `vibe dev` (#27) vai fazer a mesma descoberta.
 */
import { World } from '@vibe-engine/core';
import { createPhysics2D } from '@vibe-engine/2d';
import { createRenderer2D } from '@vibe-engine/renderer-2d';
import { startGame } from '@vibe-engine/web';
import config from './vibe.config.ts';
import controls from './src/controls.input.ts';
import level1 from './src/scenes/level-1.scene.ts';
import { Player } from './src/components/player.component.ts';

const world = new World({ seed: 1, tickRate: config.tickRate ?? 60, input: controls, scenes: { 'level-1': level1 } });
const gravity = config.physics ? config.physics.gravity : undefined;
world.setPhysics(await createPhysics2D(gravity ? { gravity: { x: gravity[0], y: gravity[1] } } : {}));
await world.start(config.startScene!);
const renderer = await createRenderer2D({ parent: document.getElementById('game')!, width: config.render!.width!, height: config.render!.height! });
const hud = document.getElementById('hud')!;
startGame(world, {
  expose: true,
  renderer: {
    render(w) {
      renderer.render(w);
      hud.textContent = `tick ${w.frame} · moedas ${w.entity('player').read(Player).coins}/5 · hash ${w.hash()}   (← → andar · espaço pular)`;
    },
  },
});
