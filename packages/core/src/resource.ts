/**
 * Resources (RFC-001 §10, #55): estado global que não é entidade (grade,
 * economia, mundo voxel). Leitura livre; mutação só por `ops`, e cada op vira
 * o evento `resource.op` (trace, replay, rede). `inspect` aparece no observe e,
 * sem `serialize`, entra no hash. Vivem na cena: trocar de cena descarta.
 */
import { defineEvent, jsonProblem } from './event.ts';

type OpFns<S> = Record<string, (state: S, ...args: any[]) => void>;
type BoundOps<O> = { [K in keyof O]: O[K] extends (state: any, ...args: infer A) => void ? (...args: A) => void : never };

export interface ResourceDef<S = any, O extends OpFns<S> = OpFns<S>, P = any> {
  readonly id: string;
  readonly create: (params: P) => S;
  readonly ops: O;
  readonly inspect: (state: S) => unknown;
  readonly serialize: ((state: S) => unknown) | undefined;
  /** Só para tipos. */
  readonly Handle: Readonly<S> & { readonly ops: BoundOps<O> };
}

export const ResourceOp = defineEvent<{ resource: string; op: string; args: unknown[] }>('resource.op');

const ID = /^[A-Z][A-Za-z0-9]*$/;

export function defineResource<S, O extends OpFns<S>, P = void>(id: string, spec: {
  create: (params: P) => S;
  ops: O;
  inspect: (state: S) => unknown;
  serialize?: (state: S) => unknown;
}): ResourceDef<S, O, P> {
  if (!ID.test(id)) throw new Error(`defineResource: id '${id}' must be PascalCase (ex.: 'VoxelWorld')`);
  for (const name of Object.keys(spec.ops)) if (name === 'ops') throw new Error(`defineResource('${id}'): an op cannot be named 'ops'`);
  return { id, create: spec.create, ops: spec.ops, inspect: spec.inspect, serialize: spec.serialize, Handle: undefined as never };
}

/**
 * Handle que o jogo recebe: lê o estado, muda só por `ops`. Escrever direto no
 * handle (nível de cima) é erro; mutação aninhada sem op não é detectada (regra do RFC).
 */
export function resourceHandle<S extends object>(def: ResourceDef<S>, state: S, onOp: (op: string, args: unknown[]) => void): ResourceDef<S>['Handle'] {
  const ops: Record<string, (...args: unknown[]) => void> = {};
  for (const [name, fn] of Object.entries(def.ops)) {
    ops[name] = (...args) => {
      const problem = jsonProblem(args, `${def.id}.ops.${name} args`);
      if (problem) throw new Error(problem);
      fn(state, ...args);
      onOp(name, structuredClone(args));
    };
  }
  return new Proxy(state, {
    get: (target, key, receiver) => (key === 'ops' ? ops : Reflect.get(target, key, receiver)),
    set: (_t, key) => { throw new Error(`${def.id}.${String(key)}: resources change only through ops (resource(${def.id}).ops.<name>(...))`); },
    deleteProperty: (_t, key) => { throw new Error(`${def.id}.${String(key)}: resources change only through ops`); },
  }) as never;
}
