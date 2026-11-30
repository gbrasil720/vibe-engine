/** Câmera 3D por tick (pura): segue o alvo a `offset`, com suavização no relógio do tick (ver regra do 2D). */
import type { Camera3D } from '@vibe-engine/3d';

export interface Cam3 { x: number; y: number; z: number }

export function camera3Step(c: typeof Camera3D.Type, from: Cam3 | null, target: Cam3, dt: number): Cam3 {
  const want = { x: target.x + c.offset.x, y: target.y + c.offset.y, z: target.z + c.offset.z };
  if (!from || c.smoothing <= 0) return want;
  const k = 1 - Math.exp(-dt / c.smoothing);
  return { x: from.x + (want.x - from.x) * k, y: from.y + (want.y - from.y) * k, z: from.z + (want.z - from.z) * k };
}
