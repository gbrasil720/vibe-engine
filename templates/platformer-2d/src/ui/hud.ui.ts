import { UiAnchor, UiImage, UiStack, UiText, definePrefab } from '@vibe-engine/core';

/** HUD: corações, moedas e fase. O system `ui.hud` mantém o conteúdo em dia com o estado. */
export const hud = definePrefab('hud', () => ({
  components: [UiAnchor({ corner: 'top-left', margin: 12 }), UiStack({ direction: 'row', gap: 10, padding: 6, background: '#f4f4f2d9' })],
  children: {
    'heart-1': [UiImage({ asset: 'sprites/heart', width: 27, height: 27 })],
    'heart-2': [UiImage({ asset: 'sprites/heart', width: 27, height: 27 })],
    'heart-3': [UiImage({ asset: 'sprites/heart', width: 27, height: 27 })],
    coins: [UiText({ size: 14 })],
    level: [UiText({ size: 14 })],
  },
}));

/** Mensagem grande no meio da tela (fase concluída, vitória, game over). */
export const banner = definePrefab('banner', () => [UiAnchor({ corner: 'center' }), UiText({ size: 32 })]);
