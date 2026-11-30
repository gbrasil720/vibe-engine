/**
 * CONCEITUAL. Andar, pular, virar. `net: 'predicted'`: roda no servidor para
 * todos (oficial) e no cliente só para o próprio jogador (predição). Quando o
 * snapshot oficial chega, a engine volta ao tick confirmado e reaplica os
 * inputs pendentes com esta mesma função. Por isso ela só depende de input,
 * estado e dt.
 */
import { defineSystem } from '@vibe-engine/engine';
import { Transform3D } from '@vibe-engine/engine/3d';
import { Player } from '../components/player.component.ts';
import { VoxelWorld } from '../resources/voxel-world.resource.ts';
import { moveAabb } from '../world/voxel-collision.ts';

const GRAVITY = 28;

export const PlayerMovement = defineSystem('player.movement', {
  stage: 'fixedUpdate',
  query: [Player, Transform3D],
  net: 'predicted',

  update({ entities, inputOf, resource, time }) {
    const voxels = resource(VoxelWorld);
    for (const e of entities) {
      const p = e.write(Player);
      const t = e.write(Transform3D);
      const input = inputOf(p.ownerId);

      p.yaw = input.number('yaw');
      p.pitch = input.number('pitch');

      const [mx, mz] = input.vector('move');
      const sin = Math.sin(p.yaw), cos = Math.cos(p.yaw);
      p.velocity.x = (mx * cos - mz * sin) * p.walkSpeed;
      p.velocity.z = (-mx * sin - mz * cos) * p.walkSpeed;
      p.velocity.y -= GRAVITY * time.dt;
      if (p.onGround && input.pressed('jump')) p.velocity.y = p.jumpSpeed;

      const box = { ...t.position, w: p.size.x, h: p.size.y, d: p.size.z };
      p.onGround = moveAabb(box, p.velocity, time.dt, voxels.isSolid).onGround;
      t.position = { x: box.x, y: box.y, z: box.z };
      t.rotation = { yaw: p.yaw, pitch: 0, roll: 0 };
    }
  },
});
