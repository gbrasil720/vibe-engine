/** CONCEITUAL (TS puro). Regras da hotbar: empilha até 64, slot vazio = count 0. */
type Slot = { block: number; count: number };
type Inv = { slots: Slot[]; selected: number };

const MAX_STACK = 64;

/** Devolve quantos itens não couberam. */
export function addItem(inv: Inv, block: number, count: number): number {
  for (const s of inv.slots) {
    if (count === 0) break;
    if (s.block === block && s.count > 0 && s.count < MAX_STACK) {
      const n = Math.min(count, MAX_STACK - s.count); s.count += n; count -= n;
    }
  }
  for (const s of inv.slots) {
    if (count === 0) break;
    if (s.count === 0) { const n = Math.min(count, MAX_STACK); s.block = block; s.count = n; count -= n; }
  }
  return count;
}

/** Tira 1 do slot selecionado; null se vazio. */
export function takeSelected(inv: Inv): number | null {
  const s = inv.slots[inv.selected];
  if (!s || s.count === 0) return null;
  s.count--;
  return s.block;
}
