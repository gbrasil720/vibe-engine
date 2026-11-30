/**
 * CONCEITUAL. Pausa durante a fase. `world.pause('gameplay')` congela os
 * systems de fixedUpdate/física, mas a UI continua respondendo.
 * (Diferente do pause do Runtime Controller, que congela tudo para debug.)
 */
import { defineSystem } from '@vibe-engine/engine';
import { UiClicked } from '@vibe-engine/engine/ui';

export const PauseMenu = defineSystem({
  id: 'ui.pause-menu',
  stage: 'update',
  reads: [UiClicked],

  update({ input, world, events, scene }) {
    const overlay = world.entity('pause-overlay');
    const toggle = () => (overlay.visible ? (overlay.hide(), world.resume('gameplay')) : (overlay.show(), world.pause('gameplay')));

    if (input.pressed('pause')) toggle();
    for (const { entity } of events.read(UiClicked)) {
      if (entity === 'btn-resume') toggle();
      if (entity === 'btn-restart') scene.restart();
      if (entity === 'btn-menu') scene.go('main-menu');
    }
  },
});
