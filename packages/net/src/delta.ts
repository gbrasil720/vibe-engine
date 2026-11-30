/**
 * Snapshot por diferença (RFC-004): só o que mudou desde um snapshot que o
 * cliente confirmou. Granularidade de componente: entidade nova vai inteira,
 * entidade que mudou leva só os componentes alterados, a que sumiu vai pelo id.
 * O resto (inputs, estados, frame) é pequeno e vai sempre. A ordem das
 * entidades importa (hash, determinismo): só vai junto quando não dá para
 * deduzir (base − removidas + novas no fim).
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
  changed: Array<[string, { hidden?: boolean; scope?: string | null; set?: Record<string, unknown>; patch?: Record<string, Record<string, unknown>>; del?: string[] }]>;
  /** Só quando a ordem não é a deduzida. */
  order?: string[];
}

const same = (a: unknown, b: unknown) => a === b || JSON.stringify(a) === JSON.stringify(b);
const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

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
      for (const [k, v] of Object.entries(value)) if (!(k in old) || !same(old[k], v)) patch[k] = v;
      if (Object.keys(old).some((k) => !(k in value))) { (c.set ??= {})[name] = value; continue; } // campo sumiu: vai inteiro
      (c.patch ??= {})[name] = patch;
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
    for (const name of c.del ?? []) delete e.components[name];
  }
  const order = d.order ?? [...base.entities.map(([id]) => id).filter((id) => !gone.has(id) && !d.added.some(([a]) => a === id)), ...d.added.map(([id]) => id)];
  return { frame: d.frame, scene: d.scene, states: d.states, inputs: d.inputs, frozenUntil: d.frozenUntil, paused: d.paused, entities: order.map((id) => [id, map.get(id)!]) };
}
