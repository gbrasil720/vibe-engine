/** CONCEITUAL. */
import { definePrefab } from '@vibe-engine/engine';
import { UiAnchor, UiStack, UiButton, UiText, UiFocus } from '@vibe-engine/engine/ui';

export const pauseOverlay = definePrefab('pause-overlay', () => [
  UiAnchor({ corner: 'center' }), UiStack({ direction: 'column', gap: 8, padding: 16, background: '#f4f4f2e6' }), UiFocus({ trap: true }),
], (panel) => {
  panel.spawn('pause-title', [UiText({ text: 'menu', size: 16, font: 'mono' })]);
  panel.spawn('btn-resume', [UiButton({ label: 'voltar ao jogo' })]);
  panel.spawn('btn-leave', [UiButton({ label: 'sair do mundo' })]);
});
