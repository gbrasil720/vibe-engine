import { UiAnchor, UiButton, UiFocus, UiStack, definePrefab } from '@vibe-engine/core';

/** Botões do menu principal, com foco preso (setas + Enter, ou mouse). */
export const mainMenu = definePrefab('main-menu', () => ({
  components: [UiAnchor({ corner: 'center', offset: { x: 0, y: 30 } }), UiStack({ gap: 10 }), UiFocus()],
  children: { play: [UiButton({ label: 'jogar' })], controls: [UiButton({ label: 'controles' })] },
}));
