import { defineComponent, t } from '@vibe-engine/core';

/** Moeda: gira (visual) e some ao ser pega. */
export const Coin = defineComponent('Coin', {});

/** Estado da partida, na entidade `game`. */
export const Game = defineComponent('Game', {
  coinsTotal: t.int({ min: 0 }),
  status: t.enum(['playing', 'won', 'game-over'] as const, { default: 'playing' }),
  ticks: t.int({ min: 0, doc: 'tempo de partida em ticks' }),
});
