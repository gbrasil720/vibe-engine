/** Monta a arena a partir do mapa: blocos viram um BlockGrid; moedas e player, entidades. */
import { PostEffect, type GridMap, type SceneSetupContext } from '@vibe-engine/core';
import { Animator, BlockGrid, Camera3D, Collider3D, Light3D, Mesh, Model, RigidBody3D, Transform3D, blockGridFromMap, cellCenter3D, standingY3D } from '@vibe-engine/3d';
import { Player } from '../components/player.component.ts';
import { Coin, Game } from '../components/game.component.ts';
import { hud, banner, controlsHint } from '../ui/hud.ui.ts';

const CAPSULE = { radius: 0.35, height: 1.4 };

export function buildArena({ spawn }: SceneSetupContext, map: GridMap): void {
  spawn('arena', [Transform3D(), BlockGrid(blockGridFromMap(map, { blocks: { grass: { color: '#8cc06c' }, stone: { color: '#a8a29e' }, crate: { color: '#d4a373' } } }))]);
  map.cells('coin').forEach((cell, i) => {
    spawn(`coin-${i + 1}`, [
      Transform3D({ position: cellCenter3D(map, cell) }),
      Mesh({ primitive: 'cylinder', size: { x: 0.6, y: 0.12, z: 0.6 }, color: '#ffc531', emissive: '#4a3500', roughness: 0.3, metalness: 0.8, material: 'toon' }),
      Collider3D.sphere({ radius: 0.4, trigger: true }),
      Coin(),
    ]);
  });
  const cell = map.cells('player')[0]!;
  const start = { ...cellCenter3D(map, cell), y: standingY3D(cell, CAPSULE.height) };
  spawn('player', [
    Transform3D({ position: start }),
    RigidBody3D({ ccd: true }),
    Collider3D.capsule({ ...CAPSULE, friction: 0 }),
    Player({ spawn: start }),
  ]);
  // O corpo visível (Kenney Blocky Characters, CC0): segue a cápsula virado para onde anda; o clipe vem do player.controller.
  // Modelo tem ~2,7 m com os pés em y=0: escala 0,52 cabe na cápsula de 1,4 m, e o offset desce os pés até a base dela.
  spawn('player-model', [Transform3D({ position: start }), Model({ asset: 'models/character', scale: 0.52, offset: { x: 0, y: -CAPSULE.height / 2, z: 0 }, material: 'toon' }), Animator({ clip: 'idle' })]);
  spawn('game', [Game({ coinsTotal: map.cells('coin').length })]);
  spawn('sun', [Light3D({ kind: 'directional', direction: { x: -0.4, y: -1, z: 0.6 }, intensity: 0.9, shadows: true })]);
  spawn('sky', [Light3D({ kind: 'ambient', intensity: 0.55 })]);
  spawn('camera', [Camera3D({ follow: 'player-model', offset: { x: 0, y: 7, z: -8 }, lookOffset: { x: 0, y: 0.5, z: 1.5 }, fov: 55, smoothing: 0.12 })]);
  // Pós-processamento discreto: vinheta cinza nas bordas (preset `vignette`). Personagem e moedas usam material toon.
  spawn('post', [PostEffect({ shader: 'vignette', uniforms: { amount: 0.18 } })]);
  spawn('hud', hud());
  spawn('banner', banner());
  spawn('controls-hint', controlsHint());
}
