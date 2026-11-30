/** CONCEITUAL. */
import { definePrefab } from '@vibe-engine/engine';
import { Transform2D, Sprite, Collider2D } from '@vibe-engine/engine/2d';
import { Coin } from '../components/coin.component.ts';

export const coin = definePrefab('coin', (at: { x: number; y: number }, value = 1) => [
  Transform2D({ x: at.x, y: at.y }),
  Sprite({ asset: 'sprites/coin', animation: 'spin' }),
  Collider2D.circle({ radius: 6, trigger: true }), // trigger: detecta, não empurra
  Coin({ value }),
]);
