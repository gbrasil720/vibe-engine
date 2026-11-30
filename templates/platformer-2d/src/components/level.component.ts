import { defineComponent, t } from '@vibe-engine/core';

/** Estado da fase, numa entidade `level`. A HUD e os testes leem daqui. */
export const Level = defineComponent('Level', {
  number: t.int({ default: 1, min: 1 }),
  width: t.number({ unit: 'px' }),
  height: t.number({ unit: 'px' }),
  coinsTotal: t.int({ min: 0 }),
  status: t.enum(['playing', 'completed', 'won', 'game-over'] as const, { default: 'playing' }),
});
