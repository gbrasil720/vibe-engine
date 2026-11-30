import { definePrefab } from '@vibe-engine/core';
import { Collider2D, Sprite, Transform2D } from '@vibe-engine/2d';

export const solid = definePrefab('solid', (p: { x: number; y: number; w: number; h: number }) => [
  Transform2D({ x: p.x, y: p.y }), Collider2D.box({ width: p.w, height: p.h }), Sprite({ width: p.w, height: p.h, color: '#1a1a1a' }),
]);
