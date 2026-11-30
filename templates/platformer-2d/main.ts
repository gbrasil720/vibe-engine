/// <reference types="vite/client" />
/**
 * Entrada do browser (`pnpm dev`). O jogo está em `src/` (arquivos por sufixo) e
 * `vibe.config.ts`, e roda igual sem tela (`pnpm vibe run`, `pnpm test`). Aqui a
 * montagem do World e a HUD são manuais; o `vibe dev` (#27), os assets (#15) e a
 * UI do jogo (#58) vão substituir isso.
 */
import { World, assetMetas, assetUrls } from '@vibe-engine/core';
import { createPhysics2D } from '@vibe-engine/2d';
import { createRenderer2D } from '@vibe-engine/renderer-2d';
import { createAudioPlayer, startGame } from '@vibe-engine/web';
import config from './vibe.config.ts';
import controls from './src/controls.input.ts';
import level1 from './src/scenes/level-1.scene.ts';
import level2 from './src/scenes/level-2.scene.ts';
import { Player } from './src/components/player.component.ts';
import { Level } from './src/components/level.component.ts';

// assets/sprites/coin.png → id 'sprites/coin' (o vibe dev, #27, vai montar isso sozinho)
const assets = assetUrls(import.meta.glob('./assets/**/*.{png,jpg,webp}', { eager: true, query: '?url', import: 'default' }) as Record<string, string>);
const sounds = assetUrls(import.meta.glob('./assets/**/*.{wav,ogg,mp3}', { eager: true, query: '?url', import: 'default' }) as Record<string, string>);
const meta = assetMetas(import.meta.glob('./assets/**/*.meta.json', { eager: true, import: 'default' }));

const world = new World({ seed: 1, tickRate: config.tickRate ?? 60, input: controls, scenes: { 'level-1': level1, 'level-2': level2 } });
const gravity = config.physics ? config.physics.gravity : undefined;
world.setPhysics(await createPhysics2D(gravity ? { gravity: { x: gravity[0], y: gravity[1] } } : {}));
await world.start(config.startScene!);

const { width = 960, height = 540, background } = config.render ?? {};
const renderer = await createRenderer2D({ parent: document.getElementById('game')!, width, height, assets, meta, pixelPerfect: true, ...(background ? { background } : {}) });

// Som: toca os eventos audio.* da simulação; o browser libera no primeiro clique ou tecla.
const audio = createAudioPlayer({ assets: sounds, volumes: { music: 0.45, sfx: 0.8 } });
await audio.load();

const hud = document.getElementById('hud')!;
const banner = document.getElementById('banner')!;
const MESSAGES = { playing: '', completed: 'fase concluída', won: 'você venceu!', 'game-over': 'game over' };
let last = '';
startGame(world, {
  expose: true,
  audio,
  renderer: {
    screenToWorld: (x, y) => renderer.screenToWorld(x, y), // mira pelo mouse (binding `pointer` do input)
    beforeTick: (w) => renderer.beforeTick(w), // interpolação entre ticks
    render(w) {
      renderer.render(w);
      if (!w.exists('player') || !w.exists('level')) return; // troca de cena em andamento
      const p = w.entity('player').read(Player);
      const level = w.entity('level').read(Level);
      const hearts = [0, 1, 2].map((i) => `<img src="${assets[i < p.lives ? 'sprites/heart' : 'sprites/heart-empty']}" alt="">`).join('');
      const html = `${hearts}<span>moedas ${p.coins}</span><span>fase ${level.number}</span>`;
      if (html !== last) hud.innerHTML = last = html;
      banner.textContent = MESSAGES[level.status];
    },
  },
});
