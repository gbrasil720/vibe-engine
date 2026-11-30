import { defineComponent, t } from '@vibe-engine/core';

/** Anda de um lado para o outro entre `left` e `right` (px). Pisar em cima ou atirar derrota. */
export const Enemy = defineComponent('Enemy', {
  left: t.number(),
  right: t.number(),
  speed: t.number({ default: 40, unit: 'px/s' }),
  dir: t.int({ default: 1, min: -1, max: 1 }),
  hp: t.int({ default: 2, min: 0, doc: 'tiros para derrotar; pisar derrota na hora' }),
  flash: t.int({ min: 0, doc: 'ticks piscando depois de levar tiro' }),
  knock: t.number({ unit: 'px/s', doc: 'empurrão do último tiro, decai sozinho' }),
});
