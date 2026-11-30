/** Teclado → ações do mapa de input (RFC-001 §12). Pura: testável sem DOM. */
import type { InputDef, InputValue } from '@vibe-engine/core';

const list = (v: unknown): string[] => (Array.isArray(v) ? v.map(String) : typeof v === 'string' ? [v] : []);

/** Valor de cada ação com binding de teclado, dado o conjunto de teclas apertadas (`KeyboardEvent.code`). */
export function actionsFromKeys(def: InputDef, keys: ReadonlySet<string>): Record<string, InputValue> {
  const out: Record<string, InputValue> = {};
  const any = (codes: unknown) => list(codes).some((c) => keys.has(c));
  for (const [name, spec] of Object.entries(def.actions)) {
    const kb = spec.keyboard as any;
    if (kb === undefined) continue;
    switch (spec.type) {
      case 'button':
        out[name] = any(kb);
        break;
      case 'axis':
        out[name] = (any(kb.positive) ? 1 : 0) - (any(kb.negative) ? 1 : 0);
        break;
      case 'vector2':
        out[name] = [(any(kb.right) ? 1 : 0) - (any(kb.left) ? 1 : 0), (any(kb.down) ? 1 : 0) - (any(kb.up) ? 1 : 0)];
        break;
      case 'number': {
        // { Digit1: 0, Digit2: 1 }: a última tecla da lista que estiver apertada vence.
        const hit = Object.entries(kb as Record<string, number>).filter(([code]) => keys.has(code)).pop();
        if (hit) out[name] = hit[1];
        break;
      }
    }
  }
  return out;
}
