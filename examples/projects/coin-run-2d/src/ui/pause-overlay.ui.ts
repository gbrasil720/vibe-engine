/** CONCEITUAL. Overlay de pausa: painel com foco preso e três botões. */
import { definePrefab } from '@vibe-engine/engine';
import { UiAnchor, UiStack, UiButton, UiText, UiFocus } from '@vibe-engine/engine/ui';

export const pauseOverlay = definePrefab('pause-overlay', () => [
  UiAnchor({ corner: 'center' }),
  UiStack({ direction: 'column', gap: 8, background: '#f4f4f2e6', padding: 16 }),
  UiFocus({ trap: true }),
], (panel) => {
  panel.spawn('pause-title', [UiText({ text: 'pausado', size: 16, font: 'mono' })]);
  panel.spawn('btn-resume', [UiButton({ label: 'continuar' })]);
  panel.spawn('btn-restart', [UiButton({ label: 'reiniciar fase' })]);
  panel.spawn('btn-menu', [UiButton({ label: 'menu principal' })]);
});
