import { defineComponent, t } from '@vibe-engine/core';

/** Anda de um lado para o outro entre `left` e `right` (px). Pisar em cima derrota. */
export const Enemy = defineComponent('Enemy', {
  left: t.number(),
  right: t.number(),
  speed: t.number({ default: 40, unit: 'px/s' }),
  dir: t.int({ default: 1, min: -1, max: 1 }),
});
