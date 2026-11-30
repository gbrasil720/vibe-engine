import { defineSystem } from '@vibe-engine/core';
import { Grounded, Transform2D } from '@vibe-engine/2d';
import { Player } from '../components/player.component.ts';
import { PlayerJumped, PlayerLanded } from '../events/gameplay.events.ts';

/**
 * Squash & stretch: estica no pulo, achata no pouso e volta ao normal em
 * poucos ticks. É escala no Transform2D (a física ignora escala).
 */
export const PlayerJuice = defineSystem('player.juice', {
  after: ['player.controller'],
  query: [Player, Transform2D],
  optional: [Grounded],
  reads: [PlayerJumped],
  update({ entities, events, emit }) {
    const jumped = events.read(PlayerJumped).length > 0;
    for (const e of entities) {
      const p = e.write(Player);
      const t = e.write(Transform2D);
      if (e.has(Grounded)) {
        if (p.airTicks > 8) {
          t.scaleX = 1.25;
          t.scaleY = 0.78;
          emit(PlayerLanded, { airTicks: p.airTicks });
        }
        p.airTicks = 0;
      } else {
        p.airTicks++;
      }
      if (jumped) {
        t.scaleX = 0.78;
        t.scaleY = 1.25;
      }
      t.scaleX += (1 - t.scaleX) * 0.22;
      t.scaleY += (1 - t.scaleY) * 0.22;
      if (Math.abs(t.scaleX - 1) < 0.01) t.scaleX = 1;
      if (Math.abs(t.scaleY - 1) < 0.01) t.scaleY = 1;
    }
  },
});
