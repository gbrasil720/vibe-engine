import { defineSystem } from '@vibe-engine/core';
import { Grounded, RigidBody2D, Sprite } from '@vibe-engine/2d';
import { Player } from '../components/player.component.ts';

export const PlayerController = defineSystem('player.controller', {
  query: [Player, RigidBody2D],
  optional: [Grounded],
  update({ entities, input }) {
    for (const e of entities) {
      const p = e.read(Player);
      const body = e.write(RigidBody2D);
      body.velocity.x = input.axis('move') * p.speed;
      if (input.pressed('jump') && e.has(Grounded)) body.velocity.y = -p.jump;
      if (input.axis('move') !== 0) e.write(Sprite).flipX = input.axis('move') < 0;
    }
  },
});
