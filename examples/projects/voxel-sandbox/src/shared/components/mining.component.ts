/** CONCEITUAL. Progresso de quebra do bloco mirado. Predito: a rachadura aparece sem esperar a rede. */
import { defineComponent, t } from '@vibe-engine/engine';

export const Mining = defineComponent('Mining', {
  target: t.vec3(),
  ticks: t.int({ default: 0 }),
}, { net: 'predicted' });
