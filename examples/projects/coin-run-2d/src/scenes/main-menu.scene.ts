/**
 * CONCEITUAL. Menu principal: título, botões e painel de opções.
 *
 * UI é entidade como qualquer outra. Por isso:
 * - cada botão tem id estável (`btn-continue`) e agentes/testes clicam por id
 *   (`ui_click` no MCP, `game.ui.click()` nos testes), sem coordenada de pixel;
 * - navegação por teclado/gamepad vem de `UiFocus` (ordem = ordem de spawn);
 * - o layout é flex simples (`UiStack`), não posicionamento absoluto.
 */
import { defineScene } from '@vibe-engine/engine';
import { UiStack, UiText, UiButton, UiSlider, UiToggle, UiFocus, UiAnchor } from '@vibe-engine/engine/ui';
import { saves } from '@vibe-engine/engine/save';
import { Progress } from '../saves/progress.save.ts';
import { Settings } from '../saves/settings.save.ts';
import { MenuActions } from '../systems/menu-actions.system.ts';

export default defineScene({
  systems: [MenuActions],
  music: 'audio/menu-theme',

  setup({ spawn }) {
    const progress = saves.load(Progress, 'auto'); // defaults se não existir
    const settings = saves.load(Settings, 'default');
    const hasSave = saves.exists(Progress, 'auto');

    spawn('title', [UiAnchor({ corner: 'top-center', margin: 48 }), UiText({ text: 'coin run', size: 28, font: 'mono' })]);
    spawn('best', [
      UiAnchor({ corner: 'bottom-left', margin: 12 }),
      UiText({ size: 10, font: 'mono', text: hasSave ? `moedas coletadas: ${progress.totalCoins}` : '' }),
    ]);

    spawn('main-panel', [UiAnchor({ corner: 'center' }), UiStack({ direction: 'column', gap: 8 }), UiFocus({ trap: true })], (panel) => {
      if (hasSave) panel.spawn('btn-continue', [UiButton({ label: 'continuar' })]);
      panel.spawn('btn-new-game', [UiButton({ label: 'novo jogo' })]);
      panel.spawn('btn-options', [UiButton({ label: 'opções' })]);
      panel.spawn('btn-quit', [UiButton({ label: 'sair' })]);
    });

    spawn('options-panel', [UiAnchor({ corner: 'center' }), UiStack({ direction: 'column', gap: 8 }), UiFocus({ trap: true })], (panel) => {
      panel.spawn('opt-music', [UiSlider({ label: 'música', value: settings.musicVolume, min: 0, max: 1, step: 0.1 })]);
      panel.spawn('opt-sfx', [UiSlider({ label: 'efeitos', value: settings.sfxVolume, min: 0, max: 1, step: 0.1 })]);
      panel.spawn('opt-fullscreen', [UiToggle({ label: 'tela cheia', value: settings.fullscreen })]);
      panel.spawn('btn-back', [UiButton({ label: 'voltar' })]);
    }, { hidden: true });
  },
});
