/**
 * CONCEITUAL. Multiplayer headless: servidor + N clientes no mesmo processo,
 * rede emulada, ticks sincronizados. Sem tela, sem portas reais.
 */
import { netTest, expect } from '@vibe-engine/engine/test';
import { Player } from '../src/shared/components/player.component.ts';
import { Inventory } from '../src/shared/components/inventory.component.ts';
import { VoxelWorld } from '../src/shared/resources/voxel-world.resource.ts';
import { BlockBroken, BlockPlaced } from '../src/shared/events/world.events.ts';
import { WorldSave } from '../src/server/saves/world.save.ts';
import { STONE, DIRT, AIR } from '../src/shared/world/block-types.ts';

const BAD_NETWORK = { latencyMs: 120, jitterMs: 25, loss: 0.02 };

async function startWorld(net: any) {
  net.server.saves.seed(WorldSave, 'mp', { name: 'mp', seed: 9, createdAt: '2026-01-01T00:00:00Z' });
  return net.startServer({ room: 'world', params: { slot: 'mp' } });
}

netTest('two players join and see each other', async ({ net }) => {
  await startWorld(net);
  const [ana, bia] = await net.spawnClients(2, { names: ['ana', 'bia'] });
  await net.step(40);
  for (const c of [ana, bia]) expect(c.world.query(Player)).toHaveLength(2);
});

netTest("a block broken by one player disappears for the other", async ({ net }) => {
  const server = await startWorld(net);
  const [ana, bia] = await net.spawnClients(2);
  await net.until(() => ana.me().read(Player).onGround && bia.me().read(Player).onGround, { maxFrames: 200 });

  const below = ana.blockBelowMe();
  server.resource(VoxelWorld).ops.setBlock(...below, DIRT);
  await net.step(2);
  ana.input.set('pitch', -1.5);
  ana.input.hold('break', 1, { frames: 10 });
  await net.settle();

  expect(server.events(BlockBroken)[0]?.payload.by).toBe(ana.playerId);
  expect(bia.resource(VoxelWorld).get(...below)).toBe(AIR);
});

netTest('prediction: the broken block vanishes locally before the server confirms', async ({ net }) => {
  await startWorld(net);
  const [ana] = await net.spawnClients(1, { network: BAD_NETWORK });
  await net.until(() => ana.me().read(Player).onGround, { maxFrames: 200 });
  const below = ana.blockBelowMe();

  ana.input.set('pitch', -1.5);
  ana.input.hold('break', 1, { frames: 60 }); // segura; quebra no tick que bater breakTicks
  await net.until(() => ana.resource(VoxelWorld).get(...below) === AIR, { maxFrames: 80 });
  expect(ana.pendingOps('setBlock')).toHaveLength(1); // ainda sem ack: só predito
  await net.settle();
  expect(ana.pendingOps('setBlock')).toHaveLength(0);
});

netTest('server rejects placing a block the player does not have; client rolls back', async ({ net }) => {
  const server = await startWorld(net);
  const [ana] = await net.spawnClients(1);
  await net.until(() => ana.me().read(Player).onGround, { maxFrames: 200 });

  // Cliente adulterado: inventário local diz que tem pedra; o oficial está vazio.
  ana.tamper.patch(ana.me(), Inventory, { slots: [{ block: STONE, count: 64 }] });
  ana.input.set('pitch', 0);
  ana.input.press('place');
  await net.settle();

  expect(server.events(BlockPlaced)).toHaveLength(0);
  expect(ana.events(BlockPlaced)).toHaveLength(0); // predição desfeita
  expect(ana.me().read(Inventory).slots[0]?.count ?? 0).toBe(0); // corrigido pelo oficial
});

netTest('two players placing in the same spot on the same tick: server order wins', async ({ net }) => {
  const server = await startWorld(net);
  const [ana, bia] = await net.spawnClients(2, { network: BAD_NETWORK, inventory: [{ block: STONE, count: 1 }] });
  await net.until(() => [ana, bia].every((c) => c.me().read(Player).onGround), { maxFrames: 200 });
  const spot = net.helpers.facingEachOtherAcrossOneAirBlock(ana, bia);

  ana.input.press('place');
  bia.input.press('place');
  await net.settle();

  expect(server.events(BlockPlaced)).toHaveLength(1);
  for (const c of [ana, bia]) expect(c.resource(VoxelWorld).get(...spot)).toBe(STONE);
  const loser = server.events(BlockPlaced)[0]?.payload.by === ana.playerId ? bia : ana;
  expect(loser.me().read(Inventory).slots[0]?.count).toBe(1); // item devolvido no rollback
});

netTest('late joiner gets seed + nearby edits only (no chunk data on the wire)', async ({ net }) => {
  const server = await startWorld(net);
  const voxels = server.resource(VoxelWorld);
  voxels.ops.setBlock(3, 40, 3, STONE);
  voxels.ops.setBlock(5000, 40, 5000, STONE); // longe: fora do interesse

  const [late] = await net.spawnClients(1);
  await net.step(10);

  expect(late.resource(VoxelWorld).get(3, 40, 3)).toBe(STONE);
  expect(late.netStats().joinPayloadBytes).toBeLessThan(2_000);
  expect(late.netStats().received('VoxelWorld.edits').chunks).not.toContain('312,2,312');
});

netTest('server persists every player and the world on leave', async ({ net }) => {
  const server = await startWorld(net);
  const [ana] = await net.spawnClients(1, { names: ['ana'] });
  await net.step(40);
  await ana.leave();

  const save = server.saves.read(WorldSave, 'mp');
  expect(save.players[ana.accountId]?.name).toBe('ana');
});

netTest('client with a different protocol version is refused explicitly', async ({ net }) => {
  await startWorld(net);
  await expect(net.spawnClients(1, { protocolVersion: 2 })).rejects.toThrow(/protocol version mismatch: client 2, server 1/);
});
