import { defineScene } from '@vibe-engine/core';
import { Camera2D, Collider2D, RigidBody2D, Sprite, Transform2D } from '@vibe-engine/2d';
import { Player } from '../components/player.component.ts';
import { coin } from '../prefabs/coin.prefab.ts';
import { solid } from '../prefabs/solid.prefab.ts';
import { Pickups } from '../systems/pickups.system.ts';
import { PlayerController } from '../systems/player-controller.system.ts';

export default defineScene({
  systems: [PlayerController, Pickups],
  setup({ spawn }) {
    spawn('ground', solid({ x: 960, y: 300, w: 1920, h: 32 }));
    spawn('platform-1', solid({ x: 420, y: 200, w: 160, h: 16 }));
    spawn('platform-2', solid({ x: 760, y: 140, w: 160, h: 16 }));
    [[300, 260], [420, 170], [760, 110], [1100, 260], [1400, 260]].forEach(([x, y], i) => spawn(`coin-${i + 1}`, coin({ x: x!, y: y! })));
    spawn('player', [Transform2D({ x: 64, y: 240 }), RigidBody2D({ ccd: true }), Collider2D.box({ width: 24, height: 32, friction: 0 }), Sprite({ width: 24, height: 32, color: '#5a5a5a', layer: 1 }), Player()]);
    spawn('camera', [Camera2D({ follow: 'player', bounds: { x: 0, y: 0, width: 1920, height: 320 } })]);
  },
});
