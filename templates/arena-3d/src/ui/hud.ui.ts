import { UiAnchor, UiStack, UiStyle, UiText, definePrefab } from '@vibe-engine/core';

export const hud = definePrefab('hud', () => ({
  components: [UiAnchor({ corner: 'top-left', margin: 12 }), UiStack({ direction: 'row', gap: 16 }), UiStyle({ use: 'panel' })],
  children: { coins: [UiText(), UiStyle({ use: 'hud' })], lives: [UiText(), UiStyle({ use: 'hud' })], time: [UiText(), UiStyle({ use: 'hud' })] },
}));

export const banner = definePrefab('banner', () => [UiAnchor({ corner: 'center' }), UiText(), UiStyle({ use: 'banner' })]);

/** Dica de controles no rodapé (antes ficava no index.html; agora a página é gerada pelo vibe dev). */
export const controlsHint = definePrefab('controls-hint', () => [UiAnchor({ corner: 'bottom', margin: 10 }), UiText({ text: 'WASD andar · espaço pular (segure para ir mais alto) · pegue todas as moedas' }), UiStyle({ use: 'hint' })]);
