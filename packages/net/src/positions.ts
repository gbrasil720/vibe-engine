/** Posição de cada entidade com Transform2D/3D (o net não depende do 2d/3d: acha os componentes pelo id). */
import { componentById, type World } from '@vibe-engine/core';

export interface Position { x: number; y: number; z: number; /** metros (3D) ou px (2D) */ m: boolean }

export function positions(world: World): Map<string, Position> {
  const T2 = componentById('Transform2D');
  const T3 = componentById('Transform3D');
  const out = new Map<string, Position>();
  for (const e of world.query()) {
    if (T2 && e.has(T2)) { const t = e.read(T2) as { x: number; y: number }; out.set(e.id, { x: t.x, y: t.y, z: 0, m: false }); }
    else if (T3 && e.has(T3)) { const p = (e.read(T3) as { position: { x: number; y: number; z: number } }).position; out.set(e.id, { ...p, m: true }); }
  }
  return out;
}
