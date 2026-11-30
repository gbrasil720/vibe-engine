/**
 * Rede em memória para testes e agentes: latência e jitter com seed, num relógio
 * virtual (o teste avança o tempo). Confiável e em ordem, como WebSocket: perda
 * de pacote aparece como atraso, não como mensagem sumida.
 */
import { createRandom } from '@vibe-engine/core';
import type { Link } from './protocol.ts';

export interface NetClock {
  readonly now: number;
  advance(ms: number): void;
}

export function createClock(): NetClock {
  let now = 0;
  return { get now() { return now; }, advance(ms) { now += ms; } };
}

export interface LinkConditions {
  /** Ida, em ms (RTT = 2 × latency). */
  latencyMs?: number;
  /** Variação extra de 0 a jitterMs por mensagem. */
  jitterMs?: number;
  seed?: number;
}

export function createLoopback(clock: NetClock, conditions: LinkConditions = {}): { client: Link; server: Link; stats: { messages: number; bytes: number } } {
  const random = createRandom(conditions.seed ?? 1);
  const stats = { messages: 0, bytes: 0 };
  let closed = false;
  const pipe = () => {
    const queue: Array<{ at: number; data: string }> = [];
    let last = 0;
    return {
      push(message: unknown) {
        if (closed) return;
        const data = JSON.stringify(message); // passa pelo fio: nada de referência compartilhada
        stats.messages++;
        stats.bytes += data.length;
        last = Math.max(last, clock.now + (conditions.latencyMs ?? 0) + random.float() * (conditions.jitterMs ?? 0));
        queue.push({ at: last, data });
      },
      pull(): unknown[] {
        const out: unknown[] = [];
        while (queue.length && queue[0]!.at <= clock.now) out.push(JSON.parse(queue.shift()!.data));
        return out;
      },
    };
  };
  const up = pipe();
  const down = pipe();
  const side = (send: ReturnType<typeof pipe>, recv: ReturnType<typeof pipe>): Link => ({
    send: (m) => send.push(m),
    receive: () => recv.pull(),
    close: () => { closed = true; },
    get closed() { return closed; },
  });
  return { client: side(up, down), server: side(down, up), stats };
}
