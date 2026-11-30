/**
 * CONCEITUAL (TS puro). Colisão AABB contra a grade, um eixo por vez.
 * Mais simples e mais estável que física genérica para mundos de blocos.
 */
export interface Aabb { x: number; y: number; z: number; w: number; h: number; d: number } // centro na base

export function moveAabb(
  box: Aabb,
  velocity: { x: number; y: number; z: number },
  dt: number,
  isSolid: (x: number, y: number, z: number) => boolean,
) {
  const hit = { x: false, y: false, z: false };
  let onGround = false;
  for (const axis of ['y', 'x', 'z'] as const) {
    const delta = velocity[axis] * dt;
    if (delta === 0) continue;
    const moved = { ...box, [axis]: box[axis] + delta };
    if (overlapsSolid(moved, isSolid)) {
      // shortcut: para antes de encostar (folga ≤ 1 tick de movimento); fazer sweep até a face se a folga incomodar.
      hit[axis] = true;
      if (axis === 'y' && delta < 0) onGround = true;
      velocity[axis] = 0;
    } else {
      box[axis] += delta;
    }
  }
  return { onGround, hit };
}

export function overlapsSolid(b: Aabb, isSolid: (x: number, y: number, z: number) => boolean) {
  for (let x = Math.floor(b.x - b.w / 2); x <= Math.floor(b.x + b.w / 2); x++)
    for (let y = Math.floor(b.y); y <= Math.floor(b.y + b.h); y++)
      for (let z = Math.floor(b.z - b.d / 2); z <= Math.floor(b.z + b.d / 2); z++)
        if (isSolid(x, y, z)) return true;
  return false;
}
