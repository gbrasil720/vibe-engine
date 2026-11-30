/** CONCEITUAL. */
import { defineComponent, t } from '@vibe-engine/engine';

export const Patrol = defineComponent('Patrol', {
  fromX: t.number(),
  toX: t.number(),
  speed: t.number({ default: 40, unit: 'px/s' }),
  direction: t.enum([-1, 1], { default: 1 }),
});
