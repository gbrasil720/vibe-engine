/** CONCEITUAL. Inimigo = patrulha + dano. Comportamento vem da composição. */
import { definePrefab } from '@vibe-engine/engine';
import { Transform2D, Sprite, RigidBody2D, Collider2D } from '@vibe-engine/engine/2d';
import { Patrol } from '../components/patrol.component.ts';
import { Hazard } from '../components/hazard.component.ts';

export const slime = definePrefab('slime', (p: { fromX: number; toX: number; y: number }) => [
  Transform2D({ x: p.fromX, y: p.y }),
  Sprite({ asset: 'sprites/slime', animation: 'walk', anchor: [0.5, 1] }),
  RigidBody2D({ type: 'kinematic' }),
  Collider2D.box({ width: 14, height: 10 }),
  Collider2D.box({ width: 12, height: 8, trigger: true, offset: [0, -1] }),
  Patrol({ fromX: p.fromX, toX: p.toX }),
  Hazard({ damage: 1 }),
]);
