/**
 * Aleatoriedade determinística (RFC-001 §5, §15). Cada system recebe um gerador
 * com seed derivada de (seed da sessão, id do system, tick): o resultado não
 * depende de quantos outros systems sortearam antes.
 */

export interface SeededRandom {
  /** [0, 1) */
  float(): number;
  /** Inteiro em [min, max], inclusive. */
  int(min: number, max: number): number;
  pick<T>(items: readonly T[]): T;
  /** Cópia embaralhada; não altera o original. */
  shuffle<T>(items: readonly T[]): T[];
  /** Id curto em base 36 (ex.: ids de entidades geradas em jogo). */
  id(length?: number): string;
}

export function fnv1a(text: string, seed = 0x811c9dc5): number {
  let h = seed;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** mulberry32: pequeno, rápido e com saída idêntica em qualquer motor JS. */
export function createRandom(seed: number): SeededRandom {
  let a = seed >>> 0;
  const float = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let x = Math.imul(a ^ (a >>> 15), a | 1);
    x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
  const int = (min: number, max: number) => {
    if (!Number.isInteger(min) || !Number.isInteger(max) || max < min) throw new RangeError(`random.int(${min}, ${max}): expected integers with min <= max`);
    return min + Math.floor(float() * (max - min + 1));
  };
  return {
    float,
    int,
    pick: (items) => {
      if (items.length === 0) throw new RangeError('random.pick: empty list');
      return items[int(0, items.length - 1)]!;
    },
    shuffle: (items) => {
      const out = [...items];
      for (let i = out.length - 1; i > 0; i--) {
        const j = int(0, i);
        [out[i], out[j]] = [out[j]!, out[i]!];
      }
      return out;
    },
    id: (length = 8) => Array.from({ length }, () => int(0, 35).toString(36)).join(''),
  };
}

export function systemRandom(sessionSeed: number, systemId: string, tick: number): SeededRandom {
  return createRandom(fnv1a(`${systemId}:${tick}`, fnv1a(String(sessionSeed))));
}
