/** CONCEITUAL. */
import { defineComponent, t } from '@vibe-engine/engine';

export const Coin = defineComponent('Coin', {
  value: t.int({ default: 1, min: 1 }),
});
