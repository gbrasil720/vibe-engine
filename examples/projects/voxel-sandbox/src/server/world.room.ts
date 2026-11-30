/**
 * CONCEITUAL. Room autoritativa do mundo. Só existe no bundle do servidor.
 *
 * Single-player é o mesmo código: "um jogador" sobe esta room num servidor
 * local, dentro do próprio browser/processo (`net.host({ local: true })`).
 * Não existe um caminho de código só para single-player.
 */
import { defineRoom } from '@vibe-engine/engine/net';
import { saves } from '@vibe-engine/engine/save';
import { VoxelWorld } from '../shared/resources/voxel-world.resource.ts';
import { PlayerJoined, PlayerLeft } from '../shared/events/world.events.ts';
import { player } from '../shared/prefabs/player.prefab.ts';
import { PlayerMovement } from '../shared/systems/player-movement.system.ts';
import { BlockInteraction } from '../shared/systems/block-interaction.system.ts';
import { createTerrain } from '../shared/world/terrain.ts';
import { Autosave } from './systems/autosave.system.ts';
import { WorldSave } from './saves/world.save.ts';

export default defineRoom<{ slot: string; create?: { name: string; seed: number } }>({
  id: 'world',
  scene: 'world',
  maxPlayers: 16,
  tickRate: 20,
  snapshotRate: 10,
  systems: [PlayerMovement, BlockInteraction, Autosave],

  // Single-player: congela o mundo quando todos os jogadores estão no menu.
  pauseWhen: 'all-players-in-menu',

  onCreate({ params, addResource, clock }) {
    if (params.create) {
      saves.create(WorldSave, { slot: params.slot, name: params.create.name, seed: params.create.seed, createdAt: clock.isoNow() });
    }
    const save = saves.load(WorldSave, params.slot);
    addResource(VoxelWorld, { seed: save.seed, edits: save.edits });
  },

  // Fronteira de confiança: nada do cliente entra sem passar por aqui.
  auth: {
    join: (req) => ({ name: req.string('name', { maxLength: 16, pattern: /^[\w -]+$/, fallback: 'player' }) }),
  },

  onJoin({ world, player: who, params, resource, emit }) {
    const save = saves.load(WorldSave, params.slot);
    const known = save.players[who.accountId];
    const terrain = createTerrain(resource(VoxelWorld).seed);
    const at = known?.position ?? { x: 0.5, y: terrain.heightAt(0, 0) + 1, z: 0.5 };

    world.spawn(`player:${who.id}`, player({
      ownerId: who.id, name: who.data.name, at, yaw: known?.yaw, inventory: known?.inventory,
    }));
    emit(PlayerJoined, { player: who.id, name: who.data.name });
  },

  onLeave({ world, player: who, systems, emit }) {
    systems.runNow('server.autosave'); // grava antes de remover
    world.despawn(`player:${who.id}`);
    emit(PlayerLeft, { player: who.id });
  },

  reconnect: { graceSeconds: 15 },

  // Lista exposta ao menu do cliente sem ele importar o save (fronteira client/server).
  listings: {
    worlds: () => saves.list(WorldSave).map((w) => ({
      slot: w.slot, name: w.data.name, minutes: Math.round(w.data.playTimeSeconds / 60), modifiedAt: w.modifiedAt,
    })),
  },
});
