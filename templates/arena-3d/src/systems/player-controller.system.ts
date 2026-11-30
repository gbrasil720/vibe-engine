import { defineSystem } from '@vibe-engine/core';
import { Grounded3D, RigidBody3D, Transform3D } from '@vibe-engine/3d';
import { Player } from '../components/player.component.ts';
import { Game } from '../components/game.component.ts';

/** WASD no plano XZ com aceleração, pulo com coyote time e jump buffer, e o corpo virado para onde anda. */
export const PlayerController = defineSystem('player.controller', {
  query: [Player, RigidBody3D, Transform3D],
  optional: [Grounded3D],
  update({ entities, input, time, world }) {
    const playing = world.entity('game').read(Game).status === 'playing';
    for (const e of entities) {
      const p = e.write(Player);
      const body = e.write(RigidBody3D);
      const grounded = e.has(Grounded3D);
      const [mx, my] = playing ? input.vector('move') : [0, 0];
      const len = Math.hypot(mx, my) || 1;
      const target = { x: (mx / len) * p.speed * Math.min(1, Math.hypot(mx, my)), z: (-my / len) * p.speed * Math.min(1, Math.hypot(mx, my)) };
      const step = (grounded ? p.accel : p.airAccel) * time.dt;
      body.velocity.x += Math.max(-step, Math.min(step, target.x - body.velocity.x));
      body.velocity.z += Math.max(-step, Math.min(step, target.z - body.velocity.z));

      p.coyote = grounded ? p.coyoteTicks : Math.max(0, p.coyote - 1);
      p.buffer = playing && input.pressed('jump') ? p.bufferTicks : Math.max(0, p.buffer - 1);
      if (p.buffer > 0 && p.coyote > 0) { body.velocity.y = p.jump; p.buffer = 0; p.coyote = 0; }
      if (input.released('jump') && body.velocity.y > 0) body.velocity.y *= 0.5; // pulo variável

      if (Math.hypot(body.velocity.x, body.velocity.z) > 0.5) p.yaw = Math.atan2(body.velocity.x, body.velocity.z);
      const pos = e.read(Transform3D).position;
      const visor = world.entity('player-visor').write(Transform3D);
      visor.position = { x: pos.x + Math.sin(p.yaw) * 0.33, y: pos.y + 0.35, z: pos.z + Math.cos(p.yaw) * 0.33 };
      visor.rotation = { x: 0, y: Math.sin(p.yaw / 2), z: 0, w: Math.cos(p.yaw / 2) };
    }
  },
});
