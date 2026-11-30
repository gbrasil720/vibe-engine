import { UiAnchor, UiStack, UiStyle, UiText, definePrefab } from '@vibe-engine/core';

export const hud = definePrefab('hud', () => ({
  components: [UiAnchor({ corner: 'top-left', margin: 12 }), UiStack({ direction: 'row', gap: 16 }), UiStyle({ use: 'panel' })],
  children: { hp: [UiText(), UiStyle({ use: 'hud' })], score: [UiText(), UiStyle({ use: 'hud' })], keys: [UiText({ text: 'esc: sair da sala' }), UiStyle({ use: 'muted' })] },
}));

export const scoreboard = definePrefab('scoreboard', () => [UiAnchor({ corner: 'top-right', margin: 12 }), UiText({ size: 13 }), UiStyle({ use: 'panel' })]);

/** Aviso central: conectando, morto (renascendo em...). */
export const waiting = definePrefab('waiting', () => [UiAnchor({ corner: 'center' }), UiText(), UiStyle({ use: 'banner' })]);
