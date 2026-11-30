import { definePrefab } from '@vibe-engine/core';
import { Collider2D, Sprite, Transform2D } from '@vibe-engine/2d';
import { Coin } from '../components/coin.component.ts';

export const coin = definePrefab('coin', (p: { x: number; y: number }) => [
  Transform2D({ x: p.x, y: p.y }), Collider2D.circle({ radius: 8, trigger: true }), Sprite({ width: 14, height: 14, color: '#9a9a9a' }), Coin(),
]);
