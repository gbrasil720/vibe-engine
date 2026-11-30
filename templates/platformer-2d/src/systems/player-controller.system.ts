import { defineSystem } from '@vibe-engine/core';
import { Grounded, RigidBody2D, Sprite } from '@vibe-engine/2d';
import { Player } from '../components/player.component.ts';
import { PlayerJumped } from '../events/gameplay.events.ts';

/** Input → velocidade. Pulo só no chão. Também escolhe o frame do sprite. */
export const PlayerController = defineSystem('player.controller', {
  query: [Player, RigidBody2D, Sprite],
  optional: [Grounded],
  update({ entities, input, emit, time }) {
    for (const e of entities) {
      const p = e.read(Player);
      const body = e.write(RigidBody2D);
      const sprite = e.write(Sprite);
      const move = p.frozen ? 0 : input.axis('move');
      body.velocity.x = move * p.speed;
      if (!p.frozen && input.pressed('jump') && e.has(Grounded)) {
        body.velocity.y = -p.jump;
        emit(PlayerJumped, { x: body.velocity.x, y: body.velocity.y });
      }
      if (move !== 0) sprite.flipX = move < 0;
      const walking = move !== 0 && e.has(Grounded);
      sprite.asset = !e.has(Grounded) || (walking && Math.floor(time.tick / 8) % 2 === 1) ? 'player-walk' : 'player-idle';
    }
  },
});
