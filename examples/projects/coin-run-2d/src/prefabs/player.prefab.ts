/**
 * CONCEITUAL. Prefab = função TS que devolve componentes. Parâmetros
 * tipados, composição normal de código, sem formato especial nem editor.
 */
import { definePrefab } from '@vibe-engine/engine';
import { Transform2D, Sprite, RigidBody2D, Collider2D } from '@vibe-engine/engine/2d';
import { Player } from '../components/player.component.ts';

export const player = definePrefab('player', (at: { x: number; y: number }) => [
  Transform2D({ x: at.x, y: at.y }),
  Sprite({ asset: 'sprites/player', animation: 'idle', anchor: [0.5, 1] }),
  RigidBody2D({ type: 'dynamic', lockRotation: true }),
  Collider2D.capsule({ width: 12, height: 22, friction: 0 }),
  Player(), // defaults do schema; sobrescreva com Player({ speed: 180 })
]);
