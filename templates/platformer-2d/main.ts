/// <reference types="vite/client" />
/**
 * Entrada do browser (`pnpm dev`). O jogo está em `src/` (arquivos por sufixo) e
 * `vibe.config.ts`, e roda igual sem tela (`pnpm vibe run`, `pnpm test`). Aqui a
 * montagem do World é manual; o `vibe dev` (#27) vai fazer a mesma descoberta.
 */
import { World, assetMetas, assetUrls } from '@vibe-engine/core';
import { createPhysics2D } from '@vibe-engine/2d';
import { createRenderer2D } from '@vibe-engine/renderer-2d';
import { createAudioPlayer, createUiOverlay, indexedDbSaveStore, startGame } from '@vibe-engine/web';
import config from './vibe.config.ts';
import controls from './src/controls.input.ts';
import level1 from './src/scenes/level-1.scene.ts';
import level2 from './src/scenes/level-2.scene.ts';
import mainMenu from './src/scenes/main-menu.scene.ts';

// assets/sprites/coin.png → id 'sprites/coin' (o vibe dev, #27, vai montar isso sozinho)
const assets = assetUrls(import.meta.glob('./assets/**/*.{png,jpg,webp}', { eager: true, query: '?url', import: 'default' }) as Record<string, string>);
const sounds = assetUrls(import.meta.glob('./assets/**/*.{wav,ogg,mp3}', { eager: true, query: '?url', import: 'default' }) as Record<string, string>);
const meta = assetMetas(import.meta.glob('./assets/**/*.meta.json', { eager: true, import: 'default' }));

// Saves no IndexedDB do browser (nos testes e no `vibe run`, em memória).
const saves = await indexedDbSaveStore('platformer-2d');
const world = new World({ seed: 1, saves, tickRate: config.tickRate ?? 60, input: controls, scenes: { 'main-menu': mainMenu, 'level-1': level1, 'level-2': level2 } });
const gravity = config.physics ? config.physics.gravity : undefined;
world.setPhysics(await createPhysics2D(gravity ? { gravity: { x: gravity[0], y: gravity[1] } } : {}));
await world.start(config.startScene!);

const { width = 960, height = 540, background } = config.render ?? {};
const renderer = await createRenderer2D({ parent: document.getElementById('game')!, width, height, assets, meta, pixelPerfect: true, ...(background ? { background } : {}) });

// Som: toca os eventos audio.* da simulação; o browser libera no primeiro clique ou tecla.
const audio = createAudioPlayer({ assets: sounds, volumes: { music: 0.45, sfx: 0.8 } });
await audio.load();

// UI do jogo (HUD, menus) desenhada em DOM por cima do canvas; o estado dela está no world.
const ui = createUiOverlay({ parent: document.getElementById('game')!, world, assets, meta });

startGame(world, {
  expose: true,
  audio,
  renderer: {
    screenToWorld: (x, y) => renderer.screenToWorld(x, y), // mira pelo mouse (binding `pointer` do input)
    beforeTick: (w) => renderer.beforeTick(w), // interpolação entre ticks
    render(w, alpha) {
      renderer.render(w, alpha);
      ui.render(w);
    },
  },
});
