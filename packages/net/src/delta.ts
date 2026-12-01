/**
 * Snapshot por diferença (RFC-004): só o que mudou desde um snapshot que o
 * cliente confirmou. Granularidade de componente: entidade nova vai inteira,
 * entidade que mudou leva só os componentes alterados, a que sumiu vai pelo id.
 * O resto (inputs, estados, frame) é pequeno e vai sempre. A ordem das
 * entidades importa (hash, determinismo): só vai junto quando não dá para
 * deduzir (base − removidas + novas no fim).
 * Campo que é lista (os tiles de um Tilemap) vai como as folhas que mudaram
 * (`deep`: caminho → valor) quando isso sai menor que a lista inteira: uma
 * explosão no cenário manda as células removidas, não o mapa (#121).
 */
import type { NetState } from '@vibe-engine/core';

type Entity = NetState['entities'][number][1];

export interface NetDelta {
  base: number;
  frame: number;
  scene: string | null;
  states: string[];
  inputs: NetState['inputs'];
  frozenUntil: number;
  paused: boolean;
  removed: string[];
  added: Array<[string, Entity]>;
  /** `set`: componente novo (inteiro). `patch`: só os campos de primeiro nível que mudaram num componente que já existia. */
  /** `deep`: folhas que mudaram dentro de campos lista, `[[campo, índice, ...], valor]`. */
  changed: Array<[string, { hidden?: boolean; scope?: string | null; set?: Record<string, unknown>; patch?: Record<string, Record<string, unknown>>; deep?: Record<string, Leaf[]>; del?: string[] }]>;
  /** Só quando a ordem não é a deduzida. */
  order?: string[];
}

type Leaf = [Array<string | number>, unknown];

const same = (a: unknown, b: unknown) => a === b || JSON.stringify(a) === JSON.stringify(b);
const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Junta em `out` as folhas diferentes entre `a` e `b` (mesma forma: desce; forma diferente: a folha é o valor novo inteiro). */
function leaves(a: unknown, b: unknown, path: Array<string | number>, out: Leaf[]): void {
  if (a === b) return;
  if (Array.isArray(a) && Array.isArray(b) && a.length === b.length) {
    for (let i = 0; i < a.length; i++) { path.push(i); leaves(a[i], b[i], path, out); path.pop(); }
    return;
  }
  if (isRecord(a) && isRecord(b) && Object.keys(a).length === Object.keys(b).length && Object.keys(a).every((k) => k in b)) {
    for (const k of Object.keys(b)) { path.push(k); leaves(a[k], b[k], path, out); path.pop(); }
    return;
  }
  if (!same(a, b)) out.push([[...path], b]);
}

export function diffState(baseTick: number, base: NetState, next: NetState): NetDelta {
  const before = new Map(base.entities);
  const nowIds = new Set(next.entities.map(([id]) => id));
  const removed = base.entities.filter(([id]) => !nowIds.has(id)).map(([id]) => id);
  const added: NetDelta['added'] = [];
  const changed: NetDelta['changed'] = [];
  for (const [id, e] of next.entities) {
    const b = before.get(id);
    if (!b) { added.push([id, e]); continue; }
    const c: NetDelta['changed'][number][1] = {};
    if (b.hidden !== e.hidden) c.hidden = e.hidden;
    if (b.scope !== e.scope) c.scope = e.scope;
    for (const [name, value] of Object.entries(e.components)) {
      if (!(name in b.components)) { (c.set ??= {})[name] = value; continue; }
      const old = b.components[name];
      if (same(old, value)) continue;
      if (!isRecord(old) || !isRecord(value)) { (c.set ??= {})[name] = value; continue; }
      const patch: Record<string, unknown> = {};
      if (Object.keys(old).some((k) => !(k in value))) { (c.set ??= {})[name] = value; continue; } // campo sumiu: vai inteiro
      const deep: Leaf[] = [];
      for (const [k, v] of Object.entries(value)) {
        if (k in old && same(old[k], v)) continue;
        if (k in old && Array.isArray(v) && Array.isArray(old[k])) {
          const found: Leaf[] = [];
          leaves(old[k], v, [k], found);
          if (JSON.stringify(found).length < JSON.stringify(v).length) { deep.push(...found); continue; }
        }
        patch[k] = v;
      }
      if (Object.keys(patch).length) (c.patch ??= {})[name] = patch;
      if (deep.length) (c.deep ??= {})[name] = deep;
    }
    for (const name of Object.keys(b.components)) if (!(name in e.components)) (c.del ??= []).push(name);
    if (Object.keys(c).length) changed.push([id, c]);
  }
  const deduced = [...base.entities.map(([id]) => id).filter((id) => nowIds.has(id)), ...added.map(([id]) => id)];
  const order = next.entities.map(([id]) => id);
  const delta: NetDelta = { base: baseTick, frame: next.frame, scene: next.scene, states: next.states, inputs: next.inputs, frozenUntil: next.frozenUntil, paused: next.paused, removed, added, changed };
  if (deduced.some((id, i) => id !== order[i])) delta.order = order;
  return delta;
}

export function applyDelta(base: NetState, d: NetDelta): NetState {
  const gone = new Set(d.removed);
  const map = new Map<string, Entity>(base.entities.filter(([id]) => !gone.has(id)).map(([id, e]) => [id, { hidden: e.hidden, scope: e.scope, components: { ...e.components } }]));
  for (const [id, e] of d.added) map.set(id, e);
  for (const [id, c] of d.changed) {
    const e = map.get(id);
    if (!e) throw new Error(`net delta: changed entity '${id}' is not in the base snapshot ${d.base}`);
    if (c.hidden !== undefined) e.hidden = c.hidden;
    if (c.scope !== undefined) e.scope = c.scope;
    for (const [name, value] of Object.entries(c.set ?? {})) e.components[name] = value;
    for (const [name, patch] of Object.entries(c.patch ?? {})) e.components[name] = { ...(e.components[name] as Record<string, unknown>), ...patch };
    for (const [name, list] of Object.entries(c.deep ?? {})) {
      const comp = structuredClone(e.components[name]) as Record<string | number, any>; // a base fica intacta (outros deltas partem dela)
      for (const [path, value] of list) {
        let at = comp;
        for (let i = 0; i < path.length - 1; i++) at = at[path[i]!];
        at[path[path.length - 1]!] = value;
      }
      e.components[name] = comp;
    }
    for (const name of c.del ?? []) delete e.components[name];
  }
  const order = d.order ?? [...base.entities.map(([id]) => id).filter((id) => !gone.has(id) && !d.added.some(([a]) => a === id)), ...d.added.map(([id]) => id)];
  return { frame: d.frame, scene: d.scene, states: d.states, inputs: d.inputs, frozenUntil: d.frozenUntil, paused: d.paused, entities: order.map((id) => [id, map.get(id)!]) };
}
