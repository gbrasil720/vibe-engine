/**
 * CONCEITUAL. `*.resource.ts` = estado global que NÃO é entidade. Shared:
 * existe no servidor (oficial) e em cada cliente (réplica).
 *
 * Milhões de blocos não cabem como entidades ECS (uma por bloco seria lento
 * e inútil). O mundo voxel vira um resource: um objeto único que systems
 * leem/escrevem via `ctx.resource(VoxelWorld)`. Continua inspecionável: o
 * `inspect` expõe chunks carregados, edições e chunks sujos, e o MCP ganha a
 * query custom `voxel_get` declarada abaixo.
 */
import { defineResource, t } from '@vibe-engine/engine';
import { createTerrain } from '../world/terrain.ts';
import { chunkKey, getLocal, index, setLocal, toChunk, type Chunk } from '../world/chunk.ts';
import { block, AIR, type BlockId } from '../world/block-types.ts';

export const VoxelWorld = defineResource('VoxelWorld', {
  create: ({ seed, edits = {} }: { seed: number; edits?: Record<string, Array<[number, BlockId]>> }) => {
    const terrain = createTerrain(seed);
    const chunks = new Map<string, Chunk>();
    const dirty = new Set<string>(); // precisam de nova malha
    // Só o que o jogador mudou, por chunk: índice local → bloco. É o que vai no save.
    const changes = new Map<string, Map<number, BlockId>>(
      Object.entries(edits).map(([k, list]) => [k, new Map(list)]),
    );

    function load(cx: number, cy: number, cz: number): Chunk {
      const key = chunkKey(cx, cy, cz);
      let c = chunks.get(key);
      if (!c) {
        c = terrain.generate(cx, cy, cz);
        for (const [i, id] of changes.get(key) ?? []) c.blocks[i] = id;
        chunks.set(key, c);
        dirty.add(key);
      }
      return c;
    }

    function get(wx: number, wy: number, wz: number): BlockId {
      const p = toChunk(wx, wy, wz);
      const c = chunks.get(chunkKey(p.cx, p.cy, p.cz));
      return c ? getLocal(c, p.x, p.y, p.z) : AIR; // chunk não carregado = ar (o streaming garante os próximos)
    }

    function set(wx: number, wy: number, wz: number, id: BlockId) {
      const p = toChunk(wx, wy, wz);
      const key = chunkKey(p.cx, p.cy, p.cz);
      setLocal(load(p.cx, p.cy, p.cz), p.x, p.y, p.z, id);
      if (!changes.has(key)) changes.set(key, new Map());
      changes.get(key)!.set(index(p.x, p.y, p.z), id);
      dirty.add(key);
      // Bloco na borda muda a malha do vizinho também.
      for (const [axis, v] of [['cx', p.x], ['cy', p.y], ['cz', p.z]] as const) {
        if (v === 0 || v === 15) {
          const n = { ...p, [axis]: p[axis] + (v === 0 ? -1 : 1) };
          dirty.add(chunkKey(n.cx, n.cy, n.cz));
        }
      }
    }

    const isSolid = (x: number, y: number, z: number) => block(get(x, y, z)).solid;
    const unload = (key: string) => { chunks.delete(key); dirty.delete(key); };
    const exportEdits = (opts?: { near: { x: number; y: number; z: number }; radiusChunks: number }) => {
      const c = opts && toChunk(Math.floor(opts.near.x), Math.floor(opts.near.y), Math.floor(opts.near.z));
      const inRange = (key: string) => {
        if (!c || !opts) return true;
        const [x, , z] = key.split(',').map(Number) as [number, number, number];
        return Math.abs(x - c.cx) <= opts.radiusChunks && Math.abs(z - c.cz) <= opts.radiusChunks;
      };
      return Object.fromEntries([...changes].filter(([k]) => inRange(k)).map(([k, m]) => [k, [...m]]));
    };

    return { seed, chunks, dirty, load, unload, get, set, isSolid, exportEdits };
  },

  // Mutações vão por "ops" nomeadas. Assim a engine consegue: registrar no
  // trace, replicar servidor → clientes e desfazer/reaplicar na predição.
  // `do` devolve o valor anterior; `undo` recebe esse valor de volta.
  ops: {
    setBlock: {
      do: (w, x: number, y: number, z: number, id: BlockId) => { const prev = w.get(x, y, z); w.set(x, y, z, id); return prev; },
      undo: (w, x: number, y: number, z: number, _id: BlockId, prev: BlockId) => w.set(x, y, z, prev),
    },
  },

  net: {
    authority: 'server',
    // Cliente aplica setBlock na hora (sem esperar a rede). Se o servidor
    // recusar ou decidir diferente, a engine desfaz com `undo` e aplica o oficial.
    predicted: ['setBlock'],
    // Ao entrar, o cliente recebe seed + edições perto dele. O terreno ele
    // gera sozinho a partir do seed: nada de mandar chunks inteiros pela rede.
    join: (w, viewer) => ({ seed: w.seed, edits: w.exportEdits({ near: viewer.position, radiusChunks: 8 }) }),
    // Depois disso, só recebe setBlock de chunks dentro deste raio.
    interest: { radiusChunks: 8 },
  },

  // O que aparece no inspector/MCP (resumo, não os 4 KB de cada chunk).
  inspect: (w) => ({ seed: w.seed, loadedChunks: w.chunks.size, dirtyChunks: w.dirty.size, editedChunks: Object.keys(w.exportEdits()).length }),

  // Tool MCP extra, só deste jogo. Agentes podem perguntar "que bloco está em x,y,z?".
  queries: {
    voxel_get: {
      input: { x: t.int(), y: t.int(), z: t.int() },
      run: (w, { x, y, z }) => ({ id: w.get(x, y, z), name: block(w.get(x, y, z)).name }),
    },
  },
});
