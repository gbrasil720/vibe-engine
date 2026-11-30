import { UiAnchor, UiButton, UiFocus, UiStack, UiText, definePrefab } from '@vibe-engine/core';

/** Menu de pausa: foco preso nos botões (setas + Enter, ou mouse). Nasce escondido. */
export const pauseMenu = definePrefab('pause-menu', () => ({
  components: [UiAnchor({ corner: 'center' }), UiStack({ gap: 10, padding: 20, background: '#f4f4f2f0' }), UiFocus()],
  children: {
    title: [UiText({ text: 'pausado', size: 22 })],
    resume: [UiButton({ label: 'continuar' })],
    restart: [UiButton({ label: 'reiniciar fase' })],
    menu: [UiButton({ label: 'menu principal' })],
  },
}));
