/** CONCEITUAL. Mensagem de fim de fase. */
import { definePrefab } from '@vibe-engine/engine';
import { UiText, UiAnchor } from '@vibe-engine/engine/ui';
import { GameState } from '../components/game-state.component.ts';

export const endBanner = definePrefab('end-banner', () => [
  UiAnchor({ corner: 'center' }),
  UiText({
    font: 'mono',
    size: 16,
    color: '#1a1a1a',
    bind: { entity: 'game', component: GameState },
    text: (g) => (g.status === 'won' ? 'fase completa' : g.status === 'lost' ? 'tente de novo' : ''),
  }),
]);
