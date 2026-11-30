/**
 * CONCEITUAL. `*.ui.ts` = prefab de interface em espaço de tela. Lê
 * GameState via `bind`, sem system próprio. O texto exibido fica no estado,
 * então agentes checam o HUD sem screenshot.
 */
import { definePrefab } from '@vibe-engine/engine';
import { UiText, UiAnchor } from '@vibe-engine/engine/ui';
import { GameState } from '../components/game-state.component.ts';

export const hud = definePrefab('hud', () => [
  UiAnchor({ corner: 'top-left', margin: 8 }),
  UiText({
    font: 'mono',
    size: 10,
    color: '#1a1a1a',
    bind: { entity: 'game', component: GameState },
    text: (g) => `moedas ${g.score}/${g.coinsTotal}   vidas ${g.lives}`,
  }),
]);
