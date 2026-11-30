/**
 * CONCEITUAL. Gameplay com sessão headless. Em projeto multiplayer,
 * `game.start({ room })` sobe servidor local + 1 cliente no mesmo processo,
 * exatamente como o modo "um jogador". Malhas não são geradas em headless
 * (sem renderer), mas mundo, colisão e regras rodam igual.
 */
import { gameTest, expect } from '@vibe-engine/engine/test';
import { Transform3D } from '@vibe-engine/engine/3d';
import { Inventory } from '../src/shared/components/inventory.component.ts';
import { Player } from '../src/shared/components/player.component.ts';
import { BlockBroken, BlockPlaced } from '../src/shared/events/world.events.ts';
import { VoxelWorld } from '../src/shared/resources/voxel-world.resource.ts';
import { WorldSave } from '../src/server/saves/world.save.ts';
import { STONE, AIR, DIRT } from '../src/shared/world/block-types.ts';

/** Mundo plano de teste: seed fixo + jogador olhando para um bloco conhecido. */
async function startFlat(game: any, inventory: Array<{ block: number; count: number }> = []) {
  game.server.saves.seed(WorldSave, 'test', {
    name: 'test', seed: 1, createdAt: '2026-01-01T00:00:00Z',
    players: { [game.accountId]: { name: 'tester', position: { x: 0.5, y: 40, z: 0.5 }, yaw: 0, inventory } },
  });
  await game.start({ room: 'world', params: { slot: 'test' } });
  await game.until(() => game.me().read(Player).onGround, { maxFrames: 200 });
  return game.server.resource(VoxelWorld);
}

gameTest('player falls and lands on terrain', async ({ game }) => {
  const voxels = await startFlat(game);
  const p = game.me().read(Transform3D).position;
  expect(voxels.isSolid(Math.floor(p.x), Math.floor(p.y) - 1, Math.floor(p.z))).toBe(true);
});

gameTest('holding break for breakTicks removes the block and adds it to inventory', async ({ game }) => {
  const voxels = await startFlat(game);
  await game.me().patch(Player, { pitch: -1.5 }); // olhando para baixo
  const p = game.me().read(Transform3D).position;
  const below: [number, number, number] = [Math.floor(p.x), Math.floor(p.y) - 1, Math.floor(p.z)];
  voxels.set(...below, DIRT); // garante o tipo do bloco (10 ticks)

  await game.input.hold('break', 1, { frames: 9 });
  expect(voxels.get(...below)).toBe(DIRT); // ainda não

  await game.input.hold('break', 1, { frames: 1 });
  expect(voxels.get(...below)).toBe(AIR);
  expect(game.events(BlockBroken)).toHaveLength(1);
  expect(game.me().read(Inventory).slots[0]).toEqual({ block: DIRT, count: 1 });
});

gameTest('releasing break resets mining progress', async ({ game }) => {
  await startFlat(game);
  await game.me().patch(Player, { pitch: -1.5 });
  await game.input.hold('break', 1, { frames: 5 });
  await game.step(1);
  await game.input.hold('break', 1, { frames: 5 });
  expect(game.events(BlockBroken)).toHaveLength(0);
});

gameTest('placing uses the selected slot and cannot trap the player', async ({ game }) => {
  const voxels = await startFlat(game, [{ block: STONE, count: 2 }]);
  await game.me().patch(Player, { pitch: -1.5 });

  await game.input.press('place'); // a face de cima do chão = onde o player está
  expect(game.events(BlockPlaced)).toHaveLength(0);

  await game.me().patch(Player, { pitch: 0 });
  const p = game.me().read(Transform3D).position;
  voxels.set(Math.floor(p.x), Math.floor(p.y), Math.floor(p.z) - 3, STONE); // parede à frente
  await game.input.press('place');
  expect(game.events(BlockPlaced)).toHaveLength(1);
  expect(game.me().read(Inventory).slots[0]!.count).toBe(1);
});

gameTest('edits survive save and reload; untouched terrain is not stored', async ({ game }) => {
  const voxels = await startFlat(game);
  voxels.set(10, 30, 10, STONE);
  voxels.set(-20, 31, 4, AIR);
  await game.server.systems.runNow('server.autosave');

  const saved = game.server.saves.read(WorldSave, 'test');
  expect(Object.keys(saved.edits)).toHaveLength(2); // 2 chunks editados, mais nada
  await game.restartApp(); // servidor local e cliente reiniciam; storage continua
  await game.start({ room: 'world', params: { slot: 'test' } });
  expect(game.server.resource(VoxelWorld).get(10, 30, 10)).toBe(STONE);
  expect(game.server.resource(VoxelWorld).get(-20, 31, 4)).toBe(AIR);
});

gameTest('MCP custom query: voxel_get', async ({ game, mcp }) => {
  const voxels = await startFlat(game);
  voxels.set(1, 50, 1, STONE);
  expect(await mcp.call('voxel_get', { x: 1, y: 50, z: 1 })).toEqual({ id: STONE, name: 'stone' });
});
