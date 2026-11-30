/** CONCEITUAL. 9 slots ligados ao Inventory do player. Ícone = tile do atlas. */
import { definePrefab } from '@vibe-engine/engine';
import { UiAnchor, UiStack, UiSlot } from '@vibe-engine/engine/ui';
import { Inventory } from '../../shared/components/inventory.component.ts';
import { block } from '../../shared/world/block-types.ts';

export const hotbar = definePrefab('hotbar', () => [
  UiAnchor({ corner: 'bottom-center', margin: 12 }),
  UiStack({ direction: 'row', gap: 2 }),
], (bar) => {
  for (let i = 0; i < 9; i++) {
    bar.spawn(`hotbar-${i}`, [UiSlot({
      bind: { entity: 'local-player', component: Inventory }, // alias do jogador deste cliente
      view: (inv) => {
        const s = inv.slots[i];
        const filled = s && s.count > 0;
        return {
          icon: filled ? { atlas: 'textures/blocks', tile: block(s.block).tiles?.side ?? 0 } : null,
          label: filled && s.count > 1 ? String(s.count) : '',
          selected: inv.selected === i,
        };
      },
    })]);
  }
});
