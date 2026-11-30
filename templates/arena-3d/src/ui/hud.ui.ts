import { UiAnchor, UiStack, UiText, definePrefab } from '@vibe-engine/core';

export const hud = definePrefab('hud', () => ({
  components: [UiAnchor({ corner: 'top-left', margin: 12 }), UiStack({ direction: 'row', gap: 14, padding: 8, background: '#f4f4f2d9' })],
  children: { coins: [UiText({ size: 15 })], lives: [UiText({ size: 15 })], time: [UiText({ size: 15 })] },
}));

export const banner = definePrefab('banner', () => [UiAnchor({ corner: 'center' }), UiText({ size: 34 })]);

/** Dica de controles no rodapé (antes ficava no index.html; agora a página é gerada pelo vibe dev). */
export const controlsHint = definePrefab('controls-hint', () => [UiAnchor({ corner: 'bottom', margin: 10 }), UiText({ text: 'WASD andar · espaço pular (segure para ir mais alto) · pegue todas as moedas', size: 12, color: '#3a3a3a' })]);
