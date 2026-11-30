/**
 * Eventos e listeners (RFC-001 §7). Evento = algo que aconteceu neste tick,
 * com payload JSON. Listener = "quando X acontecer, faça Y", rodando no fim
 * do stage em que o evento foi emitido, em ordem fixa.
 */
import type { ListenerContext } from './world.ts';

export interface EventDef<P = unknown> {
  readonly id: string;
  /** Só para tipos: `typeof CoinCollected.Payload`. */
  readonly Payload: P;
}

const ID = /^[a-z0-9-]+(\.[a-z0-9-]+)+$/;

export function defineEvent<P = Record<string, never>>(id: string): EventDef<P> {
  if (!ID.test(id)) throw new Error(`defineEvent: id '${id}' must be 'domain.name' in kebab-case (ex.: 'coin.collected')`);
  return { id, Payload: undefined as unknown as P };
}

export type ListenerHandler<P> = (payload: P, ctx: ListenerContext) => void;

export interface ListenerDef {
  readonly id: string;
  readonly handlers: ReadonlyArray<{ event: EventDef<any>; handler: ListenerHandler<any> }>;
}

export function defineListener(id: string, setup: (on: <P>(event: EventDef<P>, handler: ListenerHandler<P>) => void) => void): ListenerDef {
  if (!ID.test(id)) throw new Error(`defineListener: id '${id}' must be 'domain.name' in kebab-case (ex.: 'audio.sfx')`);
  const handlers: Array<{ event: EventDef<any>; handler: ListenerHandler<any> }> = [];
  setup((event, handler) => {
    if (handler.constructor.name === 'AsyncFunction') throw new Error(`listener '${id}': handler for '${event.id}' must be synchronous`);
    handlers.push({ event, handler });
  });
  return { id, handlers };
}

/** Payload precisa ser JSON puro (RFC-001 §7). Devolve o problema ou null. */
export function jsonProblem(value: unknown, path: string): string | null {
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return null;
  if (typeof value === 'number') return Number.isFinite(value) ? null : `${path}: expected finite number, got ${value}`;
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i++) {
      const p = jsonProblem(value[i], `${path}[${i}]`);
      if (p) return p;
    }
    return null;
  }
  if (typeof value === 'object') {
    const proto = Object.getPrototypeOf(value);
    if (proto !== Object.prototype && proto !== null) return `${path}: expected plain object, got ${proto?.constructor?.name ?? 'object'} (payloads are JSON: use ids, not references)`;
    for (const [k, v] of Object.entries(value)) {
      const p = jsonProblem(v, `${path}.${k}`);
      if (p) return p;
    }
    return null;
  }
  return `${path}: ${typeof value} is not JSON`;
}
