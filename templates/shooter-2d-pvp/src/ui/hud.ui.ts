import { UiAnchor, UiStack, UiStyle, UiText, definePrefab } from '@vibe-engine/core';

/** HUD discreto no canto superior direito: vida e arma numa linha, placar embaixo. Os controles ficam no lobby. */
export const hud = definePrefab('hud', () => ({
  components: [UiAnchor({ corner: 'top-right', margin: 8 }), UiStack({ gap: 2, align: 'end' }), UiStyle({ use: 'mini' })],
  children: { hp: [UiText(), UiStyle({ use: 'small' })], board: [UiText(), UiStyle({ use: 'small faint' })] },
}));

/** Aviso central: conectando, morto (renascendo em...). */
export const waiting = definePrefab('waiting', () => [UiAnchor({ corner: 'center' }), UiText(), UiStyle({ use: 'banner' })]);
