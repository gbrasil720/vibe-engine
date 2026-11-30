import { defineSystem } from '@vibe-engine/core';
import { Animator, Grounded3D, RigidBody3D, Transform3D } from '@vibe-engine/3d';
import { Player } from '../components/player.component.ts';
import { Game } from '../components/game.component.ts';

/** WASD no plano XZ com aceleração, pulo com coyote time e jump buffer; o modelo vira para onde anda e troca de clipe pela velocidade. */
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
      const model = world.entity('player-model');
      const tr = model.write(Transform3D);
      tr.position = { ...pos };
      tr.rotation = { x: 0, y: Math.sin(p.yaw / 2), z: 0, w: Math.cos(p.yaw / 2) };
      const anim = model.write(Animator);
      Object.assign(anim, animation(Math.hypot(body.velocity.x, body.velocity.z), grounded, p.speed));
    }
  },
});

/** Clipe pelo estado: parado, andando, correndo; no ar, a corrida em câmera lenta (o pack não tem pulo). */
export function animation(speed: number, grounded: boolean, max: number): { clip: string; speed: number } {
  if (!grounded) return { clip: 'sprint', speed: 0.5 };
  if (speed < 0.5) return { clip: 'idle', speed: 1 };
  if (speed < max * 0.6) return { clip: 'walk', speed: Math.max(0.6, speed / (max * 0.4)) };
  return { clip: 'sprint', speed: speed / max };
}
