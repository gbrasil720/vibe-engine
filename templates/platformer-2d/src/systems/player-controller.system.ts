import { defineSystem } from '@vibe-engine/core';
import { Grounded, RigidBody2D, Sprite } from '@vibe-engine/2d';
import { Player } from '../components/player.component.ts';
import { PlayerJumped } from '../events/gameplay.events.ts';

/**
 * Input → velocidade, com as técnicas de game feel de platformer:
 * aceleração (chão e ar), coyote time, jump buffer, pulo variável e queda mais
 * pesada. Também escolhe o frame do sprite (para onde olha vem da mira, em gun.control).
 */
export const PlayerController = defineSystem('player.controller', {
  query: [Player, RigidBody2D, Sprite],
  optional: [Grounded],
  update({ entities, input, emit, time }) {
    for (const e of entities) {
      const p = e.write(Player);
      const body = e.write(RigidBody2D);
      const grounded = e.has(Grounded);
      const move = p.frozen ? 0 : input.axis('move');

      // Aceleração em vez de velocidade instantânea.
      // Durante o knockback, o empurrão manda; o controle volta depois de `stun` ticks.
      if (p.stun > 0) p.stun--;
      const target = move * p.speed;
      const step = (grounded ? p.accel : p.airAccel) * time.dt;
      if (p.stun === 0) body.velocity.x += Math.max(-step, Math.min(step, target - body.velocity.x));

      // Coyote time e jump buffer: janelas curtas que perdoam o timing do jogador.
      p.coyote = grounded ? p.coyoteTicks : Math.max(0, p.coyote - 1);
      p.buffer = !p.frozen && input.pressed('jump') ? p.bufferTicks : Math.max(0, p.buffer - 1);
      if (p.buffer > 0 && p.coyote > 0) {
        body.velocity.y = -p.jump;
        p.buffer = 0;
        p.coyote = 0;
        emit(PlayerJumped, { x: body.velocity.x, y: body.velocity.y });
      }

      // Pulo variável: soltar subindo corta o pulo. Caindo: gravidade extra e limite.
      if (input.released('jump') && body.velocity.y < 0) body.velocity.y *= p.jumpCut;
      if (body.velocity.y > 0) body.velocity.y = Math.min(p.maxFall, body.velocity.y + p.fallGravity * time.dt);

      const walking = Math.abs(body.velocity.x) > 10 && grounded;
      e.write(Sprite).animation = !grounded ? 'player-jump' : walking ? 'player-walk' : 'player-idle';
    }
  },
});
