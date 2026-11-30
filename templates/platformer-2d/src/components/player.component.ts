import { defineComponent, t } from '@vibe-engine/core';

export const Player = defineComponent('Player', {
  speed: t.number({ default: 120, unit: 'px/s' }),
  jump: t.number({ default: 330, unit: 'px/s', doc: 'velocidade inicial do pulo' }),
  coins: t.int({ min: 0 }),
  lives: t.int({ default: 3, min: 0 }),
  invulnerable: t.int({ min: 0, doc: 'ticks restantes sem levar dano depois de um hit' }),
  spawn: t.vec2({ doc: 'onde o player volta quando cai do mapa' }),
  frozen: t.boolean({ doc: 'sem controle (fim de fase, game over)' }),
});
