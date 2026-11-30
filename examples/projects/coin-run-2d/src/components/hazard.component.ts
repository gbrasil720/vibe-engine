/** CONCEITUAL. Qualquer entidade com Hazard machuca o player ao encostar. */
import { defineComponent, t } from '@vibe-engine/engine';

export const Hazard = defineComponent('Hazard', {
  damage: t.int({ default: 1 }),
});
