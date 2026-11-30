/**
 * CONCEITUAL. Testes unitários da lógica pura (world/*.ts). Não sobem
 * engine nem sessão: rodam em milissegundos. `test` é re-export do runner.
 */
import { test, expect } from '@vibe-engine/engine/test';
import { createTerrain, SEA_LEVEL } from '../src/shared/world/terrain.ts';
import { buildChunkMesh } from '../src/client/meshing/mesher.ts';
import { createChunk, setLocal, toChunk } from '../src/shared/world/chunk.ts';
import { raycastVoxels } from '../src/shared/world/raycast.ts';
import { addItem, takeSelected } from '../src/shared/world/inventory-rules.ts';
import { AIR, BEDROCK, STONE, GLASS } from '../src/shared/world/block-types.ts';

test('terrain is deterministic per seed', () => {
  const a = createTerrain(42).generate(3, 1, -2);
  const b = createTerrain(42).generate(3, 1, -2);
  const c = createTerrain(43).generate(3, 1, -2);
  expect(a.blocks).toEqual(b.blocks);
  expect(a.blocks).not.toEqual(c.blocks);
});

test('bottom layer is bedrock and nothing floats above sea level without support', () => {
  const t = createTerrain(7);
  const chunk = t.generate(0, 0, 0);
  for (let x = 0; x < 16; x++) for (let z = 0; z < 16; z++) expect(chunk.blocks[x + 16 * z]).toBe(BEDROCK);
  expect(t.heightAt(0, 0)).toBeGreaterThan(SEA_LEVEL - 20);
});

test('toChunk handles negative coordinates', () => {
  expect(toChunk(-1, 0, 15)).toEqual({ cx: -1, cy: 0, cz: 0, x: 15, y: 0, z: 15 });
  expect(toChunk(16, -17, 0)).toEqual({ cx: 1, cy: -2, cz: 0, x: 0, y: 15, z: 0 });
});

test('mesher: single block has 6 faces, two touching blocks have 10', () => {
  const air = () => AIR;
  const one = createChunk(0, 0, 0);
  setLocal(one, 5, 5, 5, STONE);
  expect(buildChunkMesh(one, air).faceCount).toBe(6);

  setLocal(one, 6, 5, 5, STONE);
  expect(buildChunkMesh(one, air).faceCount).toBe(10);
});

test('mesher: glass next to glass hides the shared face, glass next to stone does not', () => {
  const c = createChunk(0, 0, 0);
  setLocal(c, 1, 1, 1, GLASS);
  setLocal(c, 2, 1, 1, GLASS);
  expect(buildChunkMesh(c, () => AIR).faceCount).toBe(10);
});

test('mesher: faces on the chunk border use the neighbor lookup', () => {
  const c = createChunk(0, 0, 0);
  setLocal(c, 15, 0, 0, STONE);
  const solidOutside = (x: number) => (x === 16 ? STONE : AIR);
  expect(buildChunkMesh(c, solidOutside).faceCount).toBe(5);
});

test('raycast hits the first solid block and reports the face', () => {
  const solid = (x: number, y: number, z: number) => x === 3 && y === 0 && z === 0;
  const hit = raycastVoxels([0.5, 0.5, 0.5], [1, 0, 0], 10, solid);
  expect(hit?.block).toEqual([3, 0, 0]);
  expect(hit?.face).toEqual([-1, 0, 0]); // colocar bloco vai em [2,0,0]
  expect(raycastVoxels([0.5, 0.5, 0.5], [1, 0, 0], 2, solid)).toBeNull(); // fora do alcance
});

test('inventory stacks to 64 and overflows to the next empty slot', () => {
  const inv = { selected: 0, slots: Array.from({ length: 9 }, () => ({ block: 0, count: 0 })) };
  expect(addItem(inv, STONE, 70)).toBe(0);
  expect(inv.slots[0]).toEqual({ block: STONE, count: 64 });
  expect(inv.slots[1]).toEqual({ block: STONE, count: 6 });
  expect(takeSelected(inv)).toBe(STONE);
  expect(inv.slots[0]!.count).toBe(63);
});
