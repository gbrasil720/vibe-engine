/**
 * Runtime de browser: loop com tick fixo (acumulador), teclado → ações e
 * render por frame. O world só avança por `step`, como no headless; o browser
 * só decide quando chamar.
 */
import type { InputValue, World } from '@vibe-engine/core';
import { actionsFromKeys } from './keyboard.ts';

export { actionsFromKeys } from './keyboard.ts';

export interface WebRenderer {
  render(world: World): void;
}

export interface RunningGame {
  stop(): void;
}

/** Ticks no máximo por frame: depois de uma aba em segundo plano, não tenta "recuperar" segundos de uma vez. */
const MAX_CATCH_UP = 5;

export function startGame(world: World, opts: { renderer?: WebRenderer; keyboard?: boolean; onError?: (err: Error) => void; expose?: boolean } = {}): RunningGame {
  const keys = new Set<string>();
  const last = new Map<string, string>();
  const syncKeys = () => {
    const map = world.inputMap;
    if (!map) return;
    for (const [action, value] of Object.entries(actionsFromKeys(map, keys))) {
      const key = JSON.stringify(value);
      if (last.get(action) === key) continue;
      last.set(action, key);
      world.input.set(action, value as InputValue);
    }
  };
  const down = (e: KeyboardEvent) => { if (!e.repeat) { keys.add(e.code); syncKeys(); } };
  const up = (e: KeyboardEvent) => { keys.delete(e.code); syncKeys(); };
  const blur = () => { keys.clear(); syncKeys(); }; // trocar de aba solta tudo
  if (opts.keyboard !== false) {
    addEventListener('keydown', down);
    addEventListener('keyup', up);
    addEventListener('blur', blur);
  }
  // Para agentes e debug no console: window.__vibe.world.observe()
  if (opts.expose) (globalThis as any).__vibe = { world };

  let raf = 0;
  let acc = 0;
  let prev = performance.now();
  let running = true;
  const frame = (now: number) => {
    if (!running) return;
    acc = Math.min(acc + (now - prev) / 1000, MAX_CATCH_UP * world.dt);
    prev = now;
    try {
      while (acc >= world.dt) {
        world.step(1);
        acc -= world.dt;
      }
      opts.renderer?.render(world);
    } catch (err) {
      running = false;
      (opts.onError ?? showError)(err as Error);
      return;
    }
    raf = requestAnimationFrame(frame);
  };
  raf = requestAnimationFrame(frame);

  return {
    stop() {
      running = false;
      cancelAnimationFrame(raf);
      removeEventListener('keydown', down);
      removeEventListener('keyup', up);
      removeEventListener('blur', blur);
    },
  };
}

/** Erro visível na página, sóbrio, com a mensagem completa (o world está envenenado: parar é o certo). */
function showError(err: Error): void {
  console.error(err);
  const box = document.createElement('pre');
  box.textContent = `vibe-engine: o jogo parou.\n\n${err.message}`;
  box.setAttribute('role', 'alert');
  box.style.cssText = 'position:fixed;inset:auto 12px 12px 12px;margin:0;padding:12px;background:#fff;color:#1a1a1a;border:1px solid #1a1a1a;font:12px ui-monospace,monospace;white-space:pre-wrap;z-index:9999';
  document.body.appendChild(box);
}
