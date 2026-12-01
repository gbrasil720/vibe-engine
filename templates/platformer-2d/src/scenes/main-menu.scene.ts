import { UiAnchor, UiClicked, UiStyle, UiText, defineScene, defineSystem } from '@vibe-engine/core';
import { mainMenu } from '../ui/main-menu.ui.ts';
import { Progress } from '../saves/progress.save.ts';

const MenuActions = defineSystem('menu.actions', {
  stage: 'update',
  reads: [UiClicked],
  update({ events, world, scene }) {
    for (const { entity } of events.read(UiClicked)) {
      if (entity === 'menu/play') scene.go('level-1', { params: { lives: 3, coins: 0 } });
      if (entity === 'menu/controls') {
        const help = world.entity('controls');
        if (help.visible) help.hide(); else help.show();
      }
    }
  },
});

export default defineScene({
  systems: [MenuActions],
  music: 'audio/music-theme',
  setup({ spawn, saves }) {
    const progress = saves.load(Progress);
    spawn('title', [UiAnchor({ corner: 'top', margin: 90 }), UiText({ text: 'platformer 2d', size: 72 }), UiStyle({ use: 'title' })]);
    spawn('subtitle', [UiAnchor({ corner: 'top', margin: 150 }), UiText({ text: 'feito com vibe-engine' }), UiStyle({ use: 'muted' })]);
    spawn('menu', mainMenu());
    if (saves.exists(Progress)) {
      spawn('records', [UiAnchor({ corner: 'top', margin: 180 }), UiStyle({ use: 'muted' }), UiText({ text: `recorde: ${progress.bestCoins} moedas · fase ${progress.levelReached}${progress.wins ? ` · ${progress.wins} vitória${progress.wins > 1 ? 's' : ''}` : ''}` })]);
    }
    spawn('controls', [
      UiAnchor({ corner: 'bottom', margin: 40 }),
      UiStyle({ use: 'panel muted' }),
      UiText({ text: 'A D ou ← → andar · espaço pular (segure para ir mais alto)\nmouse mira e atira · pise ou atire nos inimigos · Esc pausa' }),
    ], { hidden: true });
  },
});
