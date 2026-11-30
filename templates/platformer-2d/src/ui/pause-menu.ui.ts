import { UiAnchor, UiButton, UiFocus, UiStack, UiStyle, UiText, definePrefab } from '@vibe-engine/core';

/** Menu de pausa: foco preso nos botões (setas + Enter, ou mouse). Nasce escondido. */
export const pauseMenu = definePrefab('pause-menu', () => ({
  components: [UiAnchor({ corner: 'center' }), UiStack({ gap: 8, align: 'stretch' }), UiStyle({ use: 'panel' }), UiFocus()],
  children: {
    title: [UiText({ text: 'pausado' }), UiStyle({ use: 'title' })],
    resume: [UiButton({ label: 'continuar' })],
    restart: [UiButton({ label: 'reiniciar fase' })],
    menu: [UiButton({ label: 'menu principal' })],
  },
}));
