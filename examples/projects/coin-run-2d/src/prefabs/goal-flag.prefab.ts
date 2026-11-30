/** CONCEITUAL. */
import { definePrefab } from '@vibe-engine/engine';
import { Transform2D, Sprite, Collider2D } from '@vibe-engine/engine/2d';
import { Goal } from '../components/goal.component.ts';

export const goalFlag = definePrefab('goal-flag', (at: { x: number; y: number }) => [
  Transform2D({ x: at.x, y: at.y }),
  Sprite({ asset: 'sprites/flag', animation: 'wave', anchor: [0.5, 1] }),
  Collider2D.box({ width: 8, height: 32, trigger: true }),
  Goal(),
]);
