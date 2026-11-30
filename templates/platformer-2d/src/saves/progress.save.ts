import { defineSave, t } from '@vibe-engine/core';

/** Recordes do jogador. Mudou o formato? Suba `version` e escreva a migração. */
export const Progress = defineSave('progress', {
  version: 1,
  schema: {
    bestCoins: t.int({ min: 0, doc: 'mais moedas numa partida' }),
    levelReached: t.int({ default: 1, min: 1, doc: 'fase mais alta alcançada' }),
    wins: t.int({ min: 0 }),
  },
});
