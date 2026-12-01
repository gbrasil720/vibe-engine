/**
 * Eventos novos para quem só reage no visual/som (áudio, partículas, tremor).
 * Em vez de "frames depois do último visto", lembra o que já entregou: no
 * multiplayer, a reconciliação refaz ticks passados e um evento que só o
 * servidor viu (o tiro de outro jogador) aparece num frame antigo; um evento
 * previsto e depois confirmado não toca duas vezes.
 */
import type { EventRecord, World } from './world.ts';

export function createEventFeed(opts: { windowTicks?: number } = {}): (world: World) => EventRecord[] {
  const window = opts.windowTicks ?? 120;
  const seen = new Map<string, number>(); // chave → frame
  return (world) => {
    const from = Math.max(0, world.frame - window);
    const out: EventRecord[] = [];
    const count = new Map<string, number>();
    for (const e of world.observe({ entityIds: [], sinceFrame: from }).events) {
      if (e.frame >= world.frame) continue;
      // `at` (posição do som) fica fora da chave: a do servidor difere por frações da prevista e tocaria duas vezes.
      const p = e.payload;
      const base = `${e.frame}|${e.name}|${JSON.stringify(p && typeof p === 'object' && 'at' in p ? { ...p, at: undefined } : p)}`;
      // Dois eventos iguais no mesmo tick são dois; mas o do servidor (by 'net') casa com o previsto aqui.
      const source = `${e.by === 'net' ? 'r' : 'l'}|${base}`;
      const n = (count.get(source) ?? 0) + 1;
      count.set(source, n);
      const key = `${base}|${n}`;
      if (seen.has(key)) continue;
      seen.set(key, e.frame);
      out.push(e);
    }
    for (const [k, f] of seen) if (f < from) seen.delete(k);
    return out;
  };
}
