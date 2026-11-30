/**
 * CONCEITUAL. Mirar, quebrar (segurando) e colocar blocos. Toda a regra é TS
 * puro testável; o system só liga input → mundo → eventos.
 *
 * Multiplayer sem código extra de rede: o servidor roda este mesmo system com
 * o input de cada jogador (yaw, pitch, break, place). O cliente não "pede para
 * colocar bloco em x,y,z"; ele manda input, e o servidor faz o raycast. Não dá
 * para trapacear editando bloco longe ou sem ter o item no inventário.
 */
import { defineSystem } from '@vibe-engine/engine';
import { Transform3D } from '@vibe-engine/engine/3d';
import { Player } from '../components/player.component.ts';
import { Inventory } from '../components/inventory.component.ts';
import { Mining } from '../components/mining.component.ts';
import { VoxelWorld } from '../resources/voxel-world.resource.ts';
import { BlockBroken, BlockPlaced } from '../events/world.events.ts';
import { raycastVoxels } from '../world/raycast.ts';
import { overlapsSolid } from '../world/voxel-collision.ts';
import { block, AIR, WATER } from '../world/block-types.ts';
import { addItem, takeSelected } from '../world/inventory-rules.ts';

export const BlockInteraction = defineSystem({
  id: 'player.block-interaction',
  stage: 'fixedUpdate',
  after: ['player.movement'],
  query: [Player, Transform3D, Inventory],
  optional: [Mining],
  net: 'predicted',

  update({ entities, inputOf, resource, emit }) {
    const voxels = resource(VoxelWorld);
    const bodyOf = (o: (typeof entities)[number]) => {
      const { size } = o.read(Player);
      return { ...o.read(Transform3D).position, w: size.x, h: size.y, d: size.z };
    };
    for (const e of entities) {
      const p = e.read(Player);
      const input = inputOf(p.ownerId);
      const pos = e.read(Transform3D).position;
      const eye: [number, number, number] = [pos.x, pos.y + p.eyeHeight, pos.z];
      const dir: [number, number, number] = [
        -Math.sin(p.yaw) * Math.cos(p.pitch), Math.sin(p.pitch), -Math.cos(p.yaw) * Math.cos(p.pitch),
      ];
      const targetable = (x: number, y: number, z: number) => {
        const id = voxels.get(x, y, z);
        return id !== AIR && id !== WATER;
      };
      const hit = raycastVoxels(eye, dir, p.reach, targetable);

      // Quebrar: segurar acumula ticks; trocar de alvo zera.
      if (input.held('break') && hit) {
        const target = { x: hit.block[0], y: hit.block[1], z: hit.block[2] };
        const m = e.has(Mining) ? e.write(Mining) : e.add(Mining({ target })).write(Mining);
        if (m.target.x !== target.x || m.target.y !== target.y || m.target.z !== target.z) { m.target = target; m.ticks = 0; }
        const id = voxels.get(...hit.block);
        if (++m.ticks >= block(id).breakTicks) {
          voxels.ops.setBlock(...hit.block, AIR); // predito no cliente, oficial no servidor
          addItem(e.write(Inventory), block(id).drops ?? id, 1);
          e.remove(Mining);
          emit(BlockBroken, { at: hit.block, block: id, by: p.ownerId });
        }
      } else if (e.has(Mining)) {
        e.remove(Mining);
      }

      // Colocar: na face atingida, se não prender ninguém dentro do bloco.
      if (input.pressed('place') && hit) {
        const at: [number, number, number] = [hit.block[0] + hit.face[0], hit.block[1] + hit.face[1], hit.block[2] + hit.face[2]];
        const isAt = (x: number, y: number, z: number) => x === at[0] && y === at[1] && z === at[2];
        const blocksPlayer = entities.some((o) => overlapsSolid(bodyOf(o), isAt)); // nenhum jogador, você ou outro
        if (!blocksPlayer && voxels.get(...at) === AIR) {
          const id = takeSelected(e.write(Inventory));
          if (id !== null) {
            voxels.ops.setBlock(...at, id);
            emit(BlockPlaced, { at, block: id, by: p.ownerId });
          }
        }
      }

      // Hotbar
      const inv = e.write(Inventory);
      if (input.changed('hotbar')) inv.selected = input.number('hotbar');
      const scroll = input.axisPressed('hotbarScroll');
      if (scroll) inv.selected = (inv.selected + scroll + 9) % 9;
    }
  },
});

