import { defineComponent, t } from '@vibe-engine/core';

/** A pistola do player (entidade `gun`). Segurar o tiro dispara a cada `rate` ticks. */
export const Gun = defineComponent('Gun', {
  owner: t.entity(),
  rate: t.int({ default: 14, min: 1, doc: 'ticks entre tiros' }),
  cooldown: t.int({ min: 0 }),
  bulletSpeed: t.number({ default: 300, unit: 'px/s' }),
  recoil: t.number({ default: 70, min: 0, unit: 'px/s', doc: 'empurrão no player contra a direção do tiro' }),
  kick: t.number({ min: 0, unit: 'px', doc: 'recuo visual da arma, decai sozinho' }),
  shots: t.int({ min: 0, doc: 'contador para ids estáveis das balas' }),
  aim: t.vec2({ default: { x: 1, y: 0 }, doc: 'última direção de mira (unitária)' }),
});

export const Bullet = defineComponent('Bullet', {
  ttl: t.int({ default: 60, min: 0, doc: 'ticks até sumir' }),
  damage: t.int({ default: 1, min: 1 }),
});
