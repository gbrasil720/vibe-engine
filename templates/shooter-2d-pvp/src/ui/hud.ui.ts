import { UiAnchor, UiStack, UiText, definePrefab } from '@vibe-engine/core';

export const hud = definePrefab('hud', () => ({
  components: [UiAnchor({ corner: 'top-left', margin: 12 }), UiStack({ direction: 'row', gap: 14, padding: 8, background: '#f4f4f2d9' })],
  children: { hp: [UiText({ size: 15 })], score: [UiText({ size: 15 })], keys: [UiText({ text: 'Esc: sair da sala', size: 11, color: '#6a6a6a' })] },
}));

export const scoreboard = definePrefab('scoreboard', () => [UiAnchor({ corner: 'top-right', margin: 12 }), UiText({ size: 13, color: '#1a1a1a' })]);

/** Aviso central: conectando, morto (renascendo em...). */
export const waiting = definePrefab('waiting', () => [UiAnchor({ corner: 'center' }), UiText({ size: 26 })]);
