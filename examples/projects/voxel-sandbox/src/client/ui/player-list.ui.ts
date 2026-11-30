/** CONCEITUAL. */
import { definePrefab } from '@vibe-engine/engine';
import { UiAnchor, UiStack, UiText } from '@vibe-engine/engine/ui';

export const playerList = definePrefab('player-list', () => [
  UiAnchor({ corner: 'top-center', margin: 24 }),
  UiStack({ direction: 'column', padding: 8, background: '#f4f4f2e6' }),
], (panel) => {
  panel.spawn('player-list-text', [UiText({ font: 'mono', size: 10, text: '' })]);
});
