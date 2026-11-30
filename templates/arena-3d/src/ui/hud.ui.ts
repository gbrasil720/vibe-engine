import { UiAnchor, UiStack, UiText, definePrefab } from '@vibe-engine/core';

export const hud = definePrefab('hud', () => ({
  components: [UiAnchor({ corner: 'top-left', margin: 12 }), UiStack({ direction: 'row', gap: 14, padding: 8, background: '#f4f4f2d9' })],
  children: { coins: [UiText({ size: 15 })], lives: [UiText({ size: 15 })], time: [UiText({ size: 15 })] },
}));

export const banner = definePrefab('banner', () => [UiAnchor({ corner: 'center' }), UiText({ size: 34 })]);
