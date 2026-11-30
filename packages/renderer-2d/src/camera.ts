/**
 * Câmera 2D por tick (puro, sem Pixi, testável). O renderer avança a câmera no
 * mesmo relógio do alvo e interpola os dois com o mesmo alpha: a distância
 * alvo↔câmera na tela não tem ruído (alvo seguido não treme).
 */
import type { Camera2D } from '@vibe-engine/2d';

export interface CamState { x: number; y: number; lx: number; ly: number }

export function cameraStart(c: typeof Camera2D.Type, target: { x: number; y: number }, view: { width: number; height: number }): CamState {
  return { ...clampBounds(c, { x: target.x + c.offset.x, y: target.y + c.offset.y }, view), lx: 0, ly: 0 };
}

/** Um tick de câmera: lookahead, deadzone, smoothing e limites. */
export function cameraStep(c: typeof Camera2D.Type, from: CamState, target: { x: number; y: number }, velocity: { x: number; y: number }, dt: number, view: { width: number; height: number }): CamState {
  const k = 1 - Math.exp(-dt / 0.35); // lookahead desliza em ~0,35 s
  const lx = from.lx + (Math.sign(Math.round(velocity.x / 20)) * c.lookahead.x - from.lx) * k;
  const ly = from.ly + (Math.sign(Math.round(velocity.y / 20)) * c.lookahead.y - from.ly) * k;
  const want = { x: target.x + c.offset.x + lx, y: target.y + c.offset.y + ly };
  const goalX = Math.min(Math.max(from.x, want.x - c.deadzone.x), want.x + c.deadzone.x);
  const goalY = Math.min(Math.max(from.y, want.y - c.deadzone.y), want.y + c.deadzone.y);
  const sm = c.smoothing > 0 ? 1 - Math.exp(-dt / c.smoothing) : 1;
  return { ...clampBounds(c, { x: from.x + (goalX - from.x) * sm, y: from.y + (goalY - from.y) * sm }, view), lx, ly };
}

function clampBounds(c: typeof Camera2D.Type, p: { x: number; y: number }, view: { width: number; height: number }) {
  const halfW = view.width / 2 / c.zoom;
  const halfH = view.height / 2 / c.zoom;
  return {
    x: c.bounds.width > 0 ? Math.min(Math.max(p.x, c.bounds.x + halfW), c.bounds.x + c.bounds.width - halfW) : p.x,
    y: c.bounds.height > 0 ? Math.min(Math.max(p.y, c.bounds.y + halfH), c.bounds.y + c.bounds.height - halfH) : p.y,
  };
}
