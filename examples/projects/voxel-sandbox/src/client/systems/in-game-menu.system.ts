/**
 * CONCEITUAL. Esc abre o menu. Em multiplayer o mundo continua; no
 * single-player a room pausa sozinha (`pauseWhen: 'all-players-in-menu'`).
 */
import { defineSystem } from '@vibe-engine/engine';
import { UiClicked } from '@vibe-engine/engine/ui';

export const InGameMenu = defineSystem({
  id: 'client.in-game-menu',
  stage: 'update',
  net: 'client',
  reads: [UiClicked],

  update({ input, world, events, scene, net }) {
    if (input.pressed('debug')) world.entity('debug-overlay').toggle();
    world.entity('player-list').visible = input.held('menu') && net.players.length > 1;

    const menu = world.entity('pause-overlay');
    const open = (v: boolean) => {
      v ? menu.show() : menu.hide();
      v ? input.releasePointer() : input.lockPointer();
      net.setPresence({ inMenu: v });
    };
    if (input.pressed('menu')) open(!menu.visible);

    for (const { entity } of events.read(UiClicked)) {
      if (entity === 'btn-resume') open(false);
      if (entity === 'btn-leave') { net.leave(); scene.go('main-menu'); } // a room salva no onLeave
    }
  },
});
