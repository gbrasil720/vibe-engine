/**
 * CONCEITUAL. Save do mundo, guardado **pelo servidor** (no single-player, o
 * servidor local na sua máquina; num servidor dedicado, no disco dele).
 * Clientes nunca escrevem aqui.
 *
 * Só o que mudou: o terreno sai do seed. Mundo explorado por horas com 2 mil
 * blocos editados ocupa poucos KB. `storage: 'chunked'` grava cada chunk
 * editado como entrada separada (IndexedDB no browser, arquivos no Node).
 */
import { defineSave, t } from '@vibe-engine/engine/save';

const playerRecord = t.object({
  name: t.string({ maxLength: 16 }),
  position: t.vec3(),
  yaw: t.number({ default: 0 }),
  inventory: t.array(t.object({ block: t.int(), count: t.int() }), { default: [] }),
});

export const WorldSave = defineSave('world', {
  version: 2,
  storage: 'chunked',
  schema: {
    name: t.string({ maxLength: 32 }),
    seed: t.int(),
    createdAt: t.string(),
    playTimeSeconds: t.number({ default: 0 }),
    // Um registro por jogador (chave = id da conta/token), para voltar onde parou.
    players: t.record(t.string(), playerRecord, { default: {} }),
    // chunkKey → [índice local, blockId][]. Particionado pela storage 'chunked'.
    edits: t.record(t.string(), t.array(t.tuple([t.int(), t.int()])), { default: {}, partition: true }),
  },
  migrations: {
    // v1 era single-player: um único `player`.
    2: (v1: { player: unknown } & Record<string, unknown>) => {
      const { player, ...rest } = v1;
      return { ...rest, players: { local: player } };
    },
  },
});
