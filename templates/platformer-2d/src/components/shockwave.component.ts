import { defineComponent, t } from '@vibe-engine/core';

/** Onda de choque na tela (com um PostEffect `shockwave`): `effects.shockwave` avança `tick` e some no fim. */
export const Shockwave = defineComponent('Shockwave', {
  tick: t.int({ min: 0 }),
  duration: t.int({ default: 24, min: 1, doc: 'ticks até a onda acabar' }),
});
