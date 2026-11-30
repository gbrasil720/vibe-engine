/** CONCEITUAL. Estado da partida. Fica numa entidade única com id 'game'. */
import { defineComponent, t } from '@vibe-engine/engine';

export const GameState = defineComponent('GameState', {
  score: t.int({ default: 0 }),
  lives: t.int({ default: 3, min: 0 }),
  coinsTotal: t.int({ default: 0 }),
  status: t.enum(['playing', 'won', 'lost'], { default: 'playing' }),
  finished: t.boolean({ default: false, doc: 'fim de fase já tratado (evento emitido, troca agendada)' }),
});
