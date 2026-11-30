/**
 * CONCEITUAL. Só servidor. A cada 30 s e quando alguém sai: grava jogadores
 * online e as edições. Incremental: só chunks com edição nova são reescritos.
 */
import { defineSystem } from '@vibe-engine/engine';
import { Transform3D } from '@vibe-engine/engine/3d';
import { saves } from '@vibe-engine/engine/save';
import { Player } from '../../shared/components/player.component.ts';
import { Inventory } from '../../shared/components/inventory.component.ts';
import { VoxelWorld } from '../../shared/resources/voxel-world.resource.ts';
import { WorldSave } from '../saves/world.save.ts';

export const Autosave = defineSystem({
  id: 'server.autosave',
  stage: 'postUpdate',
  every: { seconds: 30 },
  query: [Player, Transform3D, Inventory],
  net: 'server',

  update({ entities, resource, room, time }) {
    saves.update(WorldSave, room.params.slot, (w) => {
      for (const e of entities) {
        const p = e.read(Player);
        w.players[p.ownerId] = { name: p.name, position: e.read(Transform3D).position, yaw: p.yaw, inventory: e.read(Inventory).slots };
      }
      w.edits = resource(VoxelWorld).exportEdits();
      w.playTimeSeconds += time.sinceLastRun.seconds;
    });
  },
});
