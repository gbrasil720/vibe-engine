/** CONCEITUAL. Reage aos botões do menu principal (ids estáveis, sem coordenadas). */
import { defineSystem, type World } from '@vibe-engine/engine';
import { UiSlider, UiToggle, UiClicked, UiChanged } from '@vibe-engine/engine/ui';
import { saves } from '@vibe-engine/engine/save';
import { audio } from '@vibe-engine/engine/audio';
import { Progress } from '../saves/progress.save.ts';
import { Settings } from '../saves/settings.save.ts';

export const MenuActions = defineSystem({
  id: 'menu.actions',
  stage: 'update',
  reads: [UiClicked, UiChanged],

  update({ events, world, scene, app }) {
    for (const { entity } of events.read(UiClicked)) {
      switch (entity) {
        case 'btn-continue':
          return scene.go(saves.load(Progress, 'auto').lastLevel);
        case 'btn-new-game':
          saves.reset(Progress, 'auto');
          return scene.go('level-1');
        case 'btn-options':
          world.entity('main-panel').hide();
          world.entity('options-panel').show(); // foco vai para o 1º controle do painel
          break;
        case 'btn-back':
          saves.save(Settings, 'default', readOptions(world));
          world.entity('options-panel').hide();
          world.entity('main-panel').show();
          break;
        case 'btn-quit':
          app.quit(); // no browser vira no-op; em build desktop (futuro) fecha
          break;
      }
    }
    // Feedback imediato dos sliders (sem esperar salvar).
    for (const { entity, value } of events.read(UiChanged)) {
      if (entity === 'opt-music') audio.bus('music').volume = value as number;
      if (entity === 'opt-sfx') audio.bus('sfx').volume = value as number;
    }
  },
});

function readOptions(world: World) {
  return {
    musicVolume: world.entity('opt-music').read(UiSlider).value,
    sfxVolume: world.entity('opt-sfx').read(UiSlider).value,
    fullscreen: world.entity('opt-fullscreen').read(UiToggle).value,
  };
}
