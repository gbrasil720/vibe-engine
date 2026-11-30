import { UiClicked, defineSystem } from '@vibe-engine/core';
import { Level } from '../components/level.component.ts';

/** Esc/P pausa e abre o menu; os botões do menu continuam, reiniciam ou voltam ao menu principal. */
export const Pause = defineSystem('game.pause', {
  stage: 'update', // roda com o jogo pausado
  reads: [UiClicked],
  update({ world, input, events, scene }) {
    const menu = world.entity('pause-menu');
    const playing = world.entity('level').read(Level).status === 'playing';
    const close = () => { world.resume(); menu.hide(); };
    if (input.pressed('pause') && playing) {
      if (world.paused) close();
      else { world.pause(); menu.show(); }
    }
    for (const { entity } of events.read(UiClicked)) {
      if (entity === 'pause-menu/resume') close();
      if (entity === 'pause-menu/restart') scene.restart();
      if (entity === 'pause-menu/menu') scene.go('main-menu');
    }
  },
});
