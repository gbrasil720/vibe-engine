/**
 * CONCEITUAL (TS puro). Raycast em grade de voxels (Amanatides & Woo):
 * percorre bloco a bloco, sem física. Devolve o bloco atingido e a face,
 * que diz onde colocar um bloco novo.
 */
export interface VoxelHit {
  block: [number, number, number];
  face: [number, number, number]; // normal da face atingida
  distance: number;
}

export function raycastVoxels(
  origin: [number, number, number],
  dir: [number, number, number],
  maxDistance: number,
  isSolid: (x: number, y: number, z: number) => boolean,
): VoxelHit | null {
  const pos = origin.map(Math.floor) as [number, number, number];
  const step = dir.map((d) => (d > 0 ? 1 : d < 0 ? -1 : 0)) as [number, number, number];
  const tDelta = dir.map((d) => (d === 0 ? Infinity : Math.abs(1 / d)));
  const tMax = dir.map((d, i) => {
    if (d === 0) return Infinity;
    const edge = d > 0 ? pos[i]! + 1 - origin[i]! : origin[i]! - pos[i]!;
    return edge * tDelta[i]!;
  });
  let face: [number, number, number] = [0, 0, 0];
  let t = 0;

  while (t <= maxDistance) {
    if (isSolid(...pos)) return { block: [...pos], face, distance: t };
    const axis = tMax[0]! < tMax[1]! ? (tMax[0]! < tMax[2]! ? 0 : 2) : tMax[1]! < tMax[2]! ? 1 : 2;
    pos[axis] += step[axis];
    t = tMax[axis]!;
    tMax[axis] += tDelta[axis]!;
    face = [0, 0, 0];
    face[axis] = -step[axis];
  }
  return null;
}
