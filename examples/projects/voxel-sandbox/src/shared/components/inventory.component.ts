/**
 * CONCEITUAL. Hotbar de 9 slots. `visibility: 'owner'`: só o dono recebe
 * (os outros jogadores não precisam ver seu inventário, e isso evita trapaça).
 */
import { defineComponent, t } from '@vibe-engine/engine';

export const Inventory = defineComponent('Inventory', {
  slots: t.array(t.object({ block: t.int(), count: t.int({ min: 0, max: 64 }) }), { length: 9 }),
  selected: t.int({ default: 0, min: 0, max: 8 }),
}, { net: 'predicted', visibility: 'owner' });
