/**
 * Matemática do áudio posicional (#119), sem Web Audio (testável no node).
 * A curva de distância é a do modelo `inverse` do PannerNode, a mesma no 2D e no 3D.
 */

export interface Vec3 { x: number; y: number; z: number }

/** Ouvinte: o que o renderer mostra. 2D: centro da vista e meia largura visível (px). 3D: câmera. */
export type AudioListenerState =
  | { kind: '2d'; x: number; y: number; halfWidth: number }
  | { kind: '3d'; position: Vec3; forward: Vec3 };

export interface SpatialOptions {
  /** Até esta distância o som toca com volume cheio (px em 2D, metros em 3D). */
  refDistance: number;
  /** Depois disto o volume para de cair. */
  maxDistance: number;
  /** Rapidez da queda (1 = inverso da distância). */
  rolloff: number;
}

export const SPATIAL_DEFAULTS: Record<'2d' | '3d', SpatialOptions> = {
  '2d': { refDistance: 300, maxDistance: 2000, rolloff: 1 },
  // Câmera em terceira pessoa fica ~8 m do jogador: os sons dele ainda saem a ~60%.
  '3d': { refDistance: 5, maxDistance: 60, rolloff: 1 },
};

/** Ganho (0..1) pela distância: `ref / (ref + rolloff · (d − ref))`, com d preso em [ref, max]. */
export function distanceGain(distance: number, o: SpatialOptions): number {
  const d = Math.min(Math.max(distance, o.refDistance), o.maxDistance);
  return o.refDistance / (o.refDistance + o.rolloff * (d - o.refDistance));
}

/** 2D: pan estéreo (−1 esquerda … 1 direita; borda da tela = lado cheio) e ganho pela distância ao centro da vista. */
export function spatial2D(src: { x: number; y: number }, l: { x: number; y: number; halfWidth: number }, o: SpatialOptions): { pan: number; gain: number } {
  const dx = src.x - l.x;
  return { pan: Math.max(-1, Math.min(1, dx / Math.max(1e-6, l.halfWidth))), gain: distanceGain(Math.hypot(dx, src.y - l.y), o) };
}

/** O renderer 3D (Babylon) é mão esquerda, com +z para dentro da tela; o Web Audio é mão direita (−z à frente). */
export const toWebAudio = (p: { x: number; y: number; z?: number }): Vec3 => ({ x: p.x, y: p.y, z: -(p.z ?? 0) });
