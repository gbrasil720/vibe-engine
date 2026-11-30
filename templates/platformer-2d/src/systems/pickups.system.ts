import { defineSystem } from '@vibe-engine/core';
import { TriggerEnter, pairWith } from '@vibe-engine/2d';
import { Coin } from '../components/coin.component.ts';
import { Player } from '../components/player.component.ts';

export const Pickups = defineSystem('gameplay.pickups', {
  stage: 'postPhysics',
  reads: [TriggerEnter],
  update({ world, events }) {
    for (const hit of events.read(TriggerEnter)) {
      const pair = pairWith(world, hit, Player);
      if (!pair?.[1].has(Coin)) continue;
      pair[0].write(Player).coins++;
      world.despawn(pair[1].id);
    }
  },
});
