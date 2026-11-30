/**
 * CONCEITUAL. Sistema de save.
 *
 * - O save é um schema versionado (mesmo `t.*` dos componentes): validado ao
 *   carregar, nunca um JSON solto.
 * - Mudou o formato? Sobe `version` e escreve uma migração. Saves antigos de
 *   jogadores continuam abrindo.
 * - Onde grava depende do ambiente, sem mudar o código do jogo:
 *   browser → IndexedDB; headless/testes → memória (ou arquivo com --save-dir);
 *   Game Cloud (futuro, opcional) → `storage: 'cloud'` com o mesmo schema.
 * - Slots nomeados ('auto', 'slot-1'...). O jogo decide quando salvar; não
 *   existe "snapshot mágico" do mundo inteiro.
 */
import { defineSave, t } from '@vibe-engine/engine/save';

export const Progress = defineSave('progress', {
  version: 2,
  schema: {
    unlockedLevels: t.array(t.string(), { default: ['level-1'] }),
    bestScores: t.record(t.string(), t.int(), { default: {} }), // level → moedas
    totalCoins: t.int({ default: 0 }),
    lastLevel: t.string({ default: 'level-1' }),
    playTimeSeconds: t.number({ default: 0 }),
  },
  migrations: {
    // v1 guardava só `levelsDone: number` e `coins: number`.
    2: (v1: { levelsDone: number; coins: number }) => ({
      unlockedLevels: Array.from({ length: v1.levelsDone + 1 }, (_, i) => `level-${i + 1}`),
      bestScores: {},
      totalCoins: v1.coins,
      lastLevel: `level-${v1.levelsDone + 1}`,
      playTimeSeconds: 0,
    }),
  },
});
