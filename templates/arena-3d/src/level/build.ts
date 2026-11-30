/** Monta a arena a partir do mapa: blocos viram um BlockGrid; moedas e player, entidades. */
import { type GridMap, type SceneSetupContext } from '@vibe-engine/core';
import { BlockGrid, Camera3D, Collider3D, Light3D, Mesh, RigidBody3D, Transform3D, blockGridFromMap, cellCenter3D, standingY3D } from '@vibe-engine/3d';
import { Player } from '../components/player.component.ts';
import { Coin, Game } from '../components/game.component.ts';
import { hud, banner } from '../ui/hud.ui.ts';

const CAPSULE = { radius: 0.35, height: 1.4 };

export function buildArena({ spawn }: SceneSetupContext, map: GridMap): void {
  spawn('arena', [Transform3D(), BlockGrid(blockGridFromMap(map, { blocks: { grass: { color: '#8cc06c' }, stone: { color: '#a8a29e' }, crate: { color: '#d4a373' } } }))]);
  map.cells('coin').forEach((cell, i) => {
    spawn(`coin-${i + 1}`, [
      Transform3D({ position: cellCenter3D(map, cell) }),
      Mesh({ primitive: 'cylinder', size: { x: 0.6, y: 0.12, z: 0.6 }, color: '#ffc531', emissive: '#4a3500', roughness: 0.3, metalness: 0.8 }),
      Collider3D.sphere({ radius: 0.4, trigger: true }),
      Coin(),
    ]);
  });
  const cell = map.cells('player')[0]!;
  const start = { ...cellCenter3D(map, cell), y: standingY3D(cell, CAPSULE.height) };
  spawn('player', [
    Transform3D({ position: start }),
    Mesh({ primitive: 'capsule', size: { x: CAPSULE.radius * 2, y: CAPSULE.height, z: CAPSULE.radius * 2 }, color: '#4f7cac', roughness: 0.5 }),
    RigidBody3D({ ccd: true }),
    Collider3D.capsule({ ...CAPSULE, friction: 0 }),
    Player({ spawn: start }),
  ]);
  // Visor na frente do player: mostra para onde ele olha (posicionado pelo player.controller).
  spawn('player-visor', [Transform3D({ position: start }), Mesh({ primitive: 'box', size: { x: 0.5, y: 0.18, z: 0.12 }, color: '#1f2933', roughness: 0.2, castShadows: false })]);
  spawn('game', [Game({ coinsTotal: map.cells('coin').length })]);
  spawn('sun', [Light3D({ kind: 'directional', direction: { x: -0.4, y: -1, z: 0.6 }, intensity: 0.9, shadows: true })]);
  spawn('sky', [Light3D({ kind: 'ambient', intensity: 0.55 })]);
  spawn('camera', [Camera3D({ follow: 'player', offset: { x: 0, y: 7, z: -8 }, lookOffset: { x: 0, y: 0.5, z: 1.5 }, fov: 55, smoothing: 0.12 })]);
  spawn('hud', hud());
  spawn('banner', banner());
}
