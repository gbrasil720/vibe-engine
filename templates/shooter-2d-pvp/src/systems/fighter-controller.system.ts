import { defineSystem } from '@vibe-engine/core';
import { Grounded, RigidBody2D, Sprite, Transform2D } from '@vibe-engine/2d';
import { Fighter } from '../components/fighter.component.ts';
import { FighterJumped, FighterLanded } from '../events/combat.events.ts';

/**
 * Input de cada jogador (`inputOf(owner)`) → velocidade, com o game feel do
 * platformer: aceleração, coyote time, jump buffer, pulo variável e queda pesada.
 * Roda igual no servidor e na predição do cliente.
 */
export const FighterController = defineSystem('fighter.controller', {
  query: [Fighter, RigidBody2D, Sprite, Transform2D],
  optional: [Grounded],
  update({ entities, inputOf, emit, time }) {
    for (const e of entities) {
      const f = e.write(Fighter);
      if (f.respawn > 0) continue;
      const input = inputOf(f.owner);
      const body = e.write(RigidBody2D);
      const grounded = e.has(Grounded);
      if (f.stun > 0) f.stun--;
      const step = (grounded ? f.accel : f.airAccel) * time.dt;
      if (f.stun === 0) body.velocity.x += Math.max(-step, Math.min(step, input.axis('move') * f.speed - body.velocity.x));

      f.coyote = grounded ? f.coyoteTicks : Math.max(0, f.coyote - 1);
      f.buffer = input.pressed('jump') ? f.bufferTicks : Math.max(0, f.buffer - 1);
      let jumped = false;
      if (f.buffer > 0 && f.coyote > 0) {
        jumped = true;
        body.velocity.y = -f.jump;
        f.buffer = 0;
        f.coyote = 0;
        emit(FighterJumped, { fighter: e.id });
      }
      if (input.released('jump') && body.velocity.y < 0) body.velocity.y *= f.jumpCut;
      if (body.velocity.y > 0) body.velocity.y = Math.min(f.maxFall, body.velocity.y + f.fallGravity * time.dt);

      // Squash & stretch e pouso.
      const t = e.write(Transform2D);
      if (grounded) {
        if (f.airTicks > 8) { t.scaleX = 1.25; t.scaleY = 0.78; emit(FighterLanded, { fighter: e.id, airTicks: f.airTicks }); }
        f.airTicks = 0;
      } else f.airTicks++;
      if (jumped) { t.scaleX = 0.78; t.scaleY = 1.25; }
      t.scaleX += (1 - t.scaleX) * 0.22;
      t.scaleY += (1 - t.scaleY) * 0.22;
      if (Math.abs(t.scaleX - 1) < 0.01) t.scaleX = 1;
      if (Math.abs(t.scaleY - 1) < 0.01) t.scaleY = 1;

      const walking = Math.abs(body.velocity.x) > 10 && grounded;
      e.write(Sprite).animation = `${f.color}-${!grounded ? 'jump' : walking ? 'walk' : 'idle'}`;
    }
  },
});
