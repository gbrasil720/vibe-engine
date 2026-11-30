/**
 * `defineSystem(id, spec)` (RFC-001 §5). Um system é uma regra do jogo: a cada
 * tick roda uma vez sobre todas as entidades que têm os componentes da query.
 */
import type { ComponentDef } from './component.ts';
import type { SystemContext } from './world.ts';
import type { EventDef } from './event.ts';
import type { StateDef } from './state.ts';

export type Stage = 'fixedUpdate' | 'postPhysics' | 'update' | 'render';
export const TICK_STAGES = ['fixedUpdate', 'postPhysics', 'update'] as const;
const STAGES: readonly Stage[] = [...TICK_STAGES, 'render'];

export interface SystemSpec {
  stage?: Stage;
  query?: ComponentDef<any>[];
  optional?: ComponentDef<any>[];
  /** Eventos que este system lê com `events.read`. */
  reads?: EventDef<any>[];
  after?: string[];
  before?: string[];
  /** Só roda quando todos estes estados estão ativos. */
  when?: StateDef[];
  every?: { ticks: number } | { seconds: number };
  /** Reservado para a RFC-004 (rede). */
  net?: 'shared' | 'server' | 'client' | 'predicted';
  update(ctx: SystemContext): void;
}

export interface SystemDef extends Readonly<Required<Pick<SystemSpec, 'stage' | 'query' | 'optional' | 'reads' | 'after' | 'before' | 'when'>>> {
  readonly id: string;
  readonly every: SystemSpec['every'] | undefined;
  readonly net: NonNullable<SystemSpec['net']>;
  readonly update: SystemSpec['update'];
}

const ID = /^[a-z0-9-]+(\.[a-z0-9-]+)+$/;

export function defineSystem(id: string, spec: SystemSpec): SystemDef {
  if (!ID.test(id)) throw new Error(`defineSystem: id '${id}' must be 'domain.name' in kebab-case (ex.: 'enemy.patrol')`);
  const stage = spec.stage ?? 'fixedUpdate';
  if (!STAGES.includes(stage)) throw new Error(`system '${id}': unknown stage '${stage}' (use ${STAGES.join(', ')})`);
  // Síncrono por contrato (RFC-001 §5). Pega `async update` na definição.
  if (spec.update.constructor.name === 'AsyncFunction') throw new Error(`system '${id}': update must be synchronous; request async work and read the result as an event`);
  return {
    id,
    stage,
    query: spec.query ?? [],
    optional: spec.optional ?? [],
    reads: spec.reads ?? [],
    when: spec.when ?? [],
    after: spec.after ?? [],
    before: spec.before ?? [],
    every: spec.every,
    net: spec.net ?? 'shared',
    update: spec.update,
  };
}

/**
 * Ordem dentro de cada stage: a ordem da lista, ajustada por `after`/`before`.
 * Ordenação topológica estável (empate = ordem da lista). Ciclo é erro.
 */
export function orderSystems(systems: readonly SystemDef[]): Map<Stage, SystemDef[]> {
  const seen = new Set<string>();
  for (const s of systems) {
    if (seen.has(s.id)) throw new Error(`system '${s.id}' registered twice`);
    seen.add(s.id);
  }
  const byStage = new Map<Stage, SystemDef[]>(STAGES.map((st) => [st, []]));
  for (const stage of STAGES) {
    const list = systems.filter((s) => s.stage === stage);
    const ids = new Set(list.map((s) => s.id));
    const deps = new Map<string, Set<string>>(list.map((s) => [s.id, new Set<string>()]));
    for (const s of list) {
      for (const a of s.after) if (ids.has(a)) deps.get(s.id)!.add(a);
      for (const b of s.before) if (ids.has(b)) deps.get(b)!.add(s.id);
    }
    // after/before apontando para system de outro stage ou inexistente é erro: provavelmente um typo.
    for (const s of list) {
      for (const ref of [...s.after, ...s.before]) {
        if (!ids.has(ref)) throw new Error(`system '${s.id}' (${stage}): after/before '${ref}' is not a ${stage} system in this world`);
      }
    }
    const out: SystemDef[] = [];
    const done = new Set<string>();
    while (out.length < list.length) {
      const next = list.find((s) => !done.has(s.id) && [...deps.get(s.id)!].every((d) => done.has(d)));
      if (!next) {
        const stuck = list.filter((s) => !done.has(s.id)).map((s) => s.id);
        throw new Error(`system order cycle in ${stage}: ${stuck.join(' → ')}`);
      }
      out.push(next);
      done.add(next.id);
    }
    byStage.set(stage, out);
  }
  return byStage;
}
