/** Demo 2D mínima: prova core + física + renderer + runtime de browser juntos. */
import { createRenderer2D } from '@vibe-engine/renderer-2d';
import { startGame } from '@vibe-engine/web';
import { Player, createWorld } from './game.ts';

const world = await createWorld({ seed: 1 });
await world.start('level-1');
const renderer = await createRenderer2D({ parent: document.getElementById('game')!, width: 960, height: 320 });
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
