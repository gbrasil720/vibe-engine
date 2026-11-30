import { defineComponent, t } from '@vibe-engine/core';

export const Player = defineComponent('Player', {
  // Movimento (game feel): ajuste aqui, os testes descrevem o efeito de cada um.
  speed: t.number({ default: 120, unit: 'px/s' }),
  accel: t.number({ default: 1500, unit: 'px/s²', doc: 'aceleração no chão' }),
  airAccel: t.number({ default: 900, unit: 'px/s²', doc: 'aceleração no ar (menos controle)' }),
  jump: t.number({ default: 330, unit: 'px/s', doc: 'velocidade inicial do pulo' }),
  jumpCut: t.number({ default: 0.45, min: 0, max: 1, doc: 'soltar o pulo subindo multiplica a velocidade por isso (pulo variável)' }),
  fallGravity: t.number({ default: 500, unit: 'px/s²', doc: 'gravidade extra caindo: sobe leve, desce firme' }),
  maxFall: t.number({ default: 420, unit: 'px/s' }),
  coyoteTicks: t.int({ default: 6, min: 0, doc: 'ainda dá para pular por N ticks depois de sair da borda' }),
  bufferTicks: t.int({ default: 6, min: 0, doc: 'apertar o pulo até N ticks antes de pousar ainda pula' }),
  // Estado
  coyote: t.int({ min: 0 }),
  airTicks: t.int({ min: 0, doc: 'ticks no ar (para o squash ao pousar)' }),
  buffer: t.int({ min: 0 }),
  coins: t.int({ min: 0 }),
  lives: t.int({ default: 3, min: 0 }),
  invulnerable: t.int({ min: 0, doc: 'ticks restantes sem levar dano depois de um hit' }),
  stun: t.int({ min: 0, doc: 'ticks sem controle depois do knockback' }),
  knockback: t.vec2({ default: { x: 180, y: 220 }, doc: 'velocidade do empurrão ao levar dano (px/s)' }),
  spawn: t.vec2({ doc: 'onde o player volta quando cai do mapa' }),
  frozen: t.boolean({ doc: 'sem controle (fim de fase, game over)' }),
});
