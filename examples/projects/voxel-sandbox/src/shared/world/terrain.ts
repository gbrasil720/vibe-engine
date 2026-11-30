/**
 * CONCEITUAL. Gerador de terreno determinístico: mesmo seed + mesma
 * coordenada = mesmo chunk, sempre. É isso que permite salvar só as
 * edições do jogador (ver saves/world.save.ts).
 *
 * `@vibe-engine/engine/math` fornece ruído e hash com seed; nada de Math.random.
 */
import { createNoise2D, hash3 } from '@vibe-engine/engine/math';
import { createChunk, setLocal, SIZE, type Chunk } from './chunk.ts';
import { AIR, BEDROCK, DIRT, GRASS, LEAVES, LOG, SAND, STONE, WATER } from './block-types.ts';

export const SEA_LEVEL = 28;
const BASE_HEIGHT = 32;

export function createTerrain(seed: number) {
  const continents = createNoise2D(seed);
  const hills = createNoise2D(seed + 1);

  const heightAt = (wx: number, wz: number) =>
    Math.floor(BASE_HEIGHT + continents(wx / 256, wz / 256) * 16 + hills(wx / 48, wz / 48) * 6);

  function generate(cx: number, cy: number, cz: number): Chunk {
    const chunk = createChunk(cx, cy, cz);
    for (let x = 0; x < SIZE; x++) {
      for (let z = 0; z < SIZE; z++) {
        const wx = cx * SIZE + x, wz = cz * SIZE + z;
        const h = heightAt(wx, wz);
        const beach = h <= SEA_LEVEL + 1;
        for (let y = 0; y < SIZE; y++) {
          const wy = cy * SIZE + y;
          let id = AIR;
          if (wy === 0) id = BEDROCK;
          else if (wy < h - 3) id = STONE;
          else if (wy < h) id = beach ? SAND : DIRT;
          else if (wy === h) id = beach ? SAND : GRASS;
          else if (wy <= SEA_LEVEL) id = WATER;
          setLocal(chunk, x, y, z, id);
        }
      }
    }
    placeTrees(chunk, seed, heightAt);
    return chunk;
  }

  return { generate, heightAt };
}

/** Árvores decididas por hash da coluna: determinístico e sem estado. */
function placeTrees(chunk: Chunk, seed: number, heightAt: (x: number, z: number) => number) {
  // shortcut: árvores não cruzam bordas de chunk (copa cortada perto da borda); resolver com "estruturas" multi-chunk depois.
  for (let x = 2; x < SIZE - 2; x++) {
    for (let z = 2; z < SIZE - 2; z++) {
      const wx = chunk.cx * SIZE + x, wz = chunk.cz * SIZE + z;
      if (hash3(seed, wx, wz) % 97 !== 0) continue; // ~1% das colunas
      const ground = heightAt(wx, wz);
      if (ground <= SEA_LEVEL + 1) continue;
      for (let i = 1; i <= 5; i++) {
        const y = ground + i - chunk.cy * SIZE;
        if (y >= 0 && y < SIZE) setLocal(chunk, x, y, z, LOG);
      }
      for (let dx = -2; dx <= 2; dx++) for (let dz = -2; dz <= 2; dz++) for (let dy = 4; dy <= 6; dy++) {
        const y = ground + dy - chunk.cy * SIZE;
        if (y < 0 || y >= SIZE || Math.abs(dx) + Math.abs(dz) > 3) continue;
        if (dx === 0 && dz === 0 && dy <= 5) continue; // tronco
        setLocal(chunk, x + dx, y, z + dz, LEAVES);
      }
    }
  }
}
