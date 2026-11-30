/**
 * Partículas 2D (#83): só visuais. O jogo pede por evento (`ParticleBurst`) ou
 * por componente (`ParticleEmitter2D`); o renderer simula na CPU com seed, então
 * a mesma rajada sai igual (screenshots de teste estáveis). O pedido fica no
 * log de eventos: dá para testar que o efeito aconteceu, sem tela.
 */
import { defineComponent, defineEvent, t } from '@vibe-engine/core';

export interface ParticleConfig {
  count: number;
  /** Segundos de vida [min, max]. */
  lifetime: [number, number];
  /** px/s [min, max]. */
  speed: [number, number];
  /** Graus [min, max]; 0 = direita, 90 = baixo (y cresce para baixo). */
  angle: [number, number];
  /** px/s² (positivo puxa para baixo). */
  gravity: number;
  /** Fração da velocidade perdida por segundo (arrasto). */
  drag: number;
  /** px no começo e no fim da vida. */
  size: [number, number];
  /** Cor no começo e no fim (#rrggbb). */
  color: [string, string];
  /** Opacidade no começo e no fim. */
  alpha: [number, number];
  /** Espalhamento da posição inicial (px). */
  spread: number;
}

const base: ParticleConfig = { count: 8, lifetime: [0.3, 0.6], speed: [20, 60], angle: [0, 360], gravity: 0, drag: 2, size: [3, 1], color: ['#ffffff', '#ffffff'], alpha: [1, 0], spread: 2 };

export const PARTICLE_PRESETS: Record<string, ParticleConfig> = {
  dust: { ...base, count: 7, lifetime: [0.25, 0.45], speed: [15, 45], angle: [180, 360], gravity: -20, size: [3, 1], color: ['#e8dcc8', '#bfb39e'], alpha: [0.9, 0], spread: 5 },
  sparks: { ...base, count: 9, lifetime: [0.12, 0.3], speed: [60, 160], gravity: 300, drag: 3, size: [2, 1], color: ['#fff3a0', '#ff8a2a'], alpha: [1, 0.2] },
  coin: { ...base, count: 10, lifetime: [0.3, 0.6], speed: [30, 80], angle: [200, 340], gravity: 120, size: [2, 1], color: ['#fff7b0', '#ffc531'], alpha: [1, 0] },
  explosion: { ...base, count: 22, lifetime: [0.25, 0.7], speed: [40, 150], gravity: 80, drag: 3, size: [5, 1], color: ['#fff0c0', '#ff5a2a'], alpha: [1, 0], spread: 4 },
  smoke: { ...base, count: 1, lifetime: [0.8, 1.4], speed: [5, 18], angle: [250, 290], gravity: -15, drag: 0.5, size: [4, 9], color: ['#9a9a9a', '#d8d8d8'], alpha: [0.5, 0], spread: 3 },
};

export type ParticleOverrides = Partial<ParticleConfig>;

/** Rajada única em (x, y). `preset` + ajustes em `config`. `angle` gira a direção do preset (graus). */
export const ParticleBurst = defineEvent<{ x: number; y: number; preset: string; config?: ParticleOverrides; angle?: number }>('particles.burst');

/** Emissor contínuo preso à entidade (usa o Transform2D dela). `rate` partículas por segundo. */
export const ParticleEmitter2D = defineComponent('ParticleEmitter2D', {
  preset: t.string({ default: 'smoke' }),
  rate: t.number({ default: 10, min: 0, doc: 'partículas por segundo' }),
  active: t.boolean({ default: true }),
  offset: t.vec2(),
  layer: t.int({ default: 5 }),
});

/** Config final (preset + ajustes); erro claro para preset desconhecido. */
export function particleConfig(preset: string, overrides: ParticleOverrides = {}): ParticleConfig {
  const p = PARTICLE_PRESETS[preset];
  if (!p) throw new Error(`unknown particle preset '${preset}' (presets: ${Object.keys(PARTICLE_PRESETS).join(', ')})`);
  return { ...p, ...overrides };
}

export interface Particle { x: number; y: number; vx: number; vy: number; age: number; life: number }

/** Partículas de uma rajada, com o gerador `rnd` (0..1, com seed). Puro. */
export function spawnParticles(cfg: ParticleConfig, x: number, y: number, rnd: () => number, angleOffset = 0, count = cfg.count): Particle[] {
  const lerp = ([a, b]: [number, number]) => a + (b - a) * rnd();
  return Array.from({ length: count }, () => {
    const a = ((lerp(cfg.angle) + angleOffset) * Math.PI) / 180;
    const s = lerp(cfg.speed);
    return { x: x + (rnd() * 2 - 1) * cfg.spread, y: y + (rnd() * 2 - 1) * cfg.spread, vx: Math.cos(a) * s, vy: Math.sin(a) * s, age: 0, life: lerp(cfg.lifetime) };
  });
}

/** Avança as partículas `dt` segundos e devolve as vivas. Puro (muta a lista dada). */
export function stepParticles(list: Particle[], cfg: ParticleConfig, dt: number): Particle[] {
  const keep = Math.max(0, 1 - cfg.drag * dt);
  for (const p of list) {
    p.vy += cfg.gravity * dt;
    p.vx *= keep;
    p.vy *= keep;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.age += dt;
  }
  return list.filter((p) => p.age < p.life);
}
