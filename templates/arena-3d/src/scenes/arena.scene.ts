import { defineScene } from '@vibe-engine/core';
import map from '../maps/arena.map.ts';
import { buildArena } from '../level/build.ts';
import { PlayerController } from '../systems/player-controller.system.ts';
import { CoinSpin, Hud, Rules } from '../systems/rules.system.ts';

export default defineScene({
  systems: [PlayerController, Rules, CoinSpin, Hud],
  setup: (ctx) => buildArena(ctx, map),
});
