/**
 * `definePrefab(id, params => componentes | { components, children })` (RFC-001 §8).
 * O resultado é um array de componentes (dá para compor com `...`), com os
 * filhos e a origem (prefab + params) anexados para o spawn e o trace.
 */
import type { ComponentInit } from './component.ts';

export interface PrefabOutput extends Array<ComponentInit<any>> {
  /** Filhos: viram entidades `pai/nome`. */
  readonly children?: Record<string, ComponentInit<any>[]>;
  readonly prefab?: { id: string; params: unknown };
}

type PrefabResult = ComponentInit<any>[] | { components: ComponentInit<any>[]; children?: Record<string, ComponentInit<any>[]> };

export type PrefabDef<P> = ((params: P) => PrefabOutput) & { readonly id: string };

const ID = /^[a-z0-9]+(-[a-z0-9]+)*$/;

export function definePrefab<P = void>(id: string, build: (params: P) => PrefabResult): PrefabDef<P> {
  if (!ID.test(id)) throw new Error(`definePrefab: id '${id}' must be kebab-case (ex.: 'goal-flag')`);
  const make = (params: P): PrefabOutput => {
    const result = build(params);
    const out = [...(Array.isArray(result) ? result : result.components)] as PrefabOutput;
    Object.defineProperty(out, 'prefab', { value: { id, params: structuredClone(params) } });
    if (!Array.isArray(result) && result.children) Object.defineProperty(out, 'children', { value: result.children });
    return out;
  };
  Object.defineProperty(make, 'id', { value: id, enumerable: true });
  return make as PrefabDef<P>;
}
