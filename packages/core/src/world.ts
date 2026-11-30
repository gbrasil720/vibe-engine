/**
 * World headless (RFC-001 §4–§6, §13–§14). Só avança por `step()`: não tem
 * loop próprio. Loop em tempo real, sessões e pause de debug são do Runtime
 * Controller (Fase 2).
 */
import type { ComponentDef, ComponentInit } from './component.ts';
import { orderSystems, TICK_STAGES, type Stage, type SystemDef } from './system.ts';
import { fnv1a, systemRandom, type SeededRandom } from './random.ts';

export type EntityId = string;

export interface EntityRef {
  readonly id: EntityId;
  readonly visible: boolean;
  has(c: ComponentDef<any>): boolean;
  read<T>(c: ComponentDef<T>): Readonly<T>;
  write<T>(c: ComponentDef<T>): T;
  add(init: ComponentInit<any>): void;
  remove(c: ComponentDef<any>): void;
  child(name: string): EntityRef;
  spawnChild(name: string, components: ComponentInit<any>[]): void;
  show(): void;
  hide(): void;
}

export interface SystemContext {
  world: World;
  entities: EntityRef[];
  time: { tick: number; dt: number; elapsed: number; sinceLastRun: number };
  random: SeededRandom;
}

export interface Observation {
  /** Número do tick de simulação (não é frame de render). */
  frame: number;
  simTimeMs: number;
  entities: Record<EntityId, Record<string, unknown>>;
  hidden: EntityId[];
}

interface EntityData {
  components: Map<string, { def: ComponentDef<any>; value: any }>;
  hidden: boolean;
}

type Command =
  | { kind: 'spawn'; id: EntityId; components: ComponentInit<any>[]; hidden: boolean }
  | { kind: 'despawn'; id: EntityId }
  | { kind: 'add'; id: EntityId; init: ComponentInit<any> }
  | { kind: 'remove'; id: EntityId; component: string };

const ENTITY_ID = /^\S+$/;

export class World {
  readonly tickRate: number;
  readonly dt: number;
  readonly seed: number;
  private _frame = 0;
  private _paused = false;
  private readonly entities = new Map<EntityId, EntityData>();
  private systems: SystemDef[] = [];
  private schedule = new Map<Stage, SystemDef[]>();
  private readonly lastRun = new Map<string, number>();
  /** Fila de comandos estruturais enquanto um stage roda; null = fora de stage (aplica na hora). */
  private pending: Command[] | null = null;
  /** Componentes escritos pelo system em execução, para validar depois dele. */
  private written: Array<{ id: EntityId; def: ComponentDef<any> }> | null = null;

  constructor(opts: { tickRate?: number; seed?: number } = {}) {
    this.tickRate = opts.tickRate ?? 60;
    if (!Number.isInteger(this.tickRate) || this.tickRate <= 0) throw new RangeError(`tickRate must be a positive integer, got ${this.tickRate}`);
    this.seed = opts.seed ?? 1;
    if (!Number.isInteger(this.seed)) throw new RangeError(`seed must be an integer, got ${this.seed}`);
    this.dt = 1 / this.tickRate;
  }

  get frame(): number {
    return this._frame;
  }

  get paused(): boolean {
    return this._paused;
  }

  /** Congela fixedUpdate e postPhysics (e a física, quando existir). `update` continua. */
  pause(): void {
    this._paused = true;
  }

  resume(): void {
    this._paused = false;
  }

  addSystems(systems: SystemDef[]): void {
    const next = [...this.systems, ...systems];
    this.schedule = orderSystems(next); // valida tudo antes de aceitar
    this.systems = next;
  }

  /** Ordem efetiva por stage (para inspeção e MCP/CLI). */
  getSchedule(): Record<Stage, string[]> {
    return Object.fromEntries([...this.schedule].map(([stage, list]) => [stage, list.map((s) => s.id)])) as Record<Stage, string[]>;
  }

  // ---------- entidades ----------

  spawn(id: EntityId, components: ComponentInit<any>[], opts: { hidden?: boolean } = {}): void {
    if (!ENTITY_ID.test(id)) throw new Error(`entity id must be a non-empty string without spaces, got '${id}'`);
    if (this.entities.has(id) || this.pending?.some((c) => c.kind === 'spawn' && c.id === id)) throw new Error(`entity '${id}' already exists`);
    const slash = id.lastIndexOf('/');
    const parent = id.slice(0, slash);
    if (slash > 0 && !this.entities.has(parent) && !this.pending?.some((c) => c.kind === 'spawn' && c.id === parent)) throw new Error(`entity '${id}': parent '${parent}' does not exist`);
    const seen = new Set<string>();
    for (const init of components) {
      if (seen.has(init.component.id)) throw new Error(`entity '${id}': component ${init.component.id} given twice`);
      seen.add(init.component.id);
    }
    this.command({ kind: 'spawn', id, components, hidden: opts.hidden ?? false });
  }

  despawn(id: EntityId): void {
    this.require(id);
    this.command({ kind: 'despawn', id });
  }

  exists(id: EntityId): boolean {
    return this.entities.has(id);
  }

  entity(id: EntityId): EntityRef {
    this.require(id);
    return this.ref(id);
  }

  /** Entidades com todos os componentes dados, em ordem de spawn. */
  query(...components: ComponentDef<any>[]): EntityRef[] {
    const out: EntityRef[] = [];
    for (const [id, e] of this.entities) {
      if (components.every((c) => e.components.has(c.id))) out.push(this.ref(id));
    }
    return out;
  }

  // ---------- simulação ----------

  /** Avança exatamente `frames` ticks. Devolve o tick atual. */
  step(frames = 1): number {
    if (!Number.isInteger(frames) || frames < 0) throw new RangeError(`frames must be a non-negative integer, got ${frames}`);
    for (let i = 0; i < frames; i++) {
      for (const stage of TICK_STAGES) {
        if (this._paused && stage !== 'update') continue;
        this.runStage(stage);
      }
      this._frame++;
    }
    return this._frame;
  }

  private runStage(stage: Stage): void {
    this.pending = [];
    try {
      for (const system of this.schedule.get(stage) ?? []) {
        if (!this.due(system)) continue;
        const last = this.lastRun.get(system.id) ?? -1;
        const ctx: SystemContext = {
          world: this,
          entities: this.query(...system.query),
          time: { tick: this._frame, dt: this.dt, elapsed: this._frame * this.dt, sinceLastRun: (this._frame - last) * this.dt },
          random: systemRandom(this.seed, system.id, this._frame),
        };
        this.written = [];
        try {
          system.update(ctx);
        } catch (err) {
          throw new Error(`system '${system.id}' (${stage}, tick ${this._frame}) failed: ${(err as Error).message}`, { cause: err });
        }
        for (const w of this.written) {
          const value = this.entities.get(w.id)?.components.get(w.def.id)?.value;
          const problem = w.def.check(value);
          if (problem) throw new Error(`system '${system.id}' wrote invalid ${w.def.id} on '${w.id}': ${problem}`);
        }
        this.written = null;
        this.lastRun.set(system.id, this._frame);
      }
      // Listeners do stage entram aqui (#54), antes dos comandos.
      const commands = this.pending;
      this.pending = null;
      for (const c of commands) this.apply(c);
    } finally {
      this.pending = null;
      this.written = null;
    }
  }

  private due(system: SystemDef): boolean {
    if (!system.every) return true;
    const ticks = 'ticks' in system.every ? system.every.ticks : Math.round(system.every.seconds * this.tickRate);
    if (!Number.isInteger(ticks) || ticks < 1) throw new Error(`system '${system.id}': every must be at least 1 tick`);
    return (this._frame + 1) % ticks === 0;
  }

  // ---------- observação ----------

  /** Cópia desligada do estado: mexer no resultado nunca altera o world. */
  observe(opts: { entityIds?: EntityId[]; components?: ComponentDef<any>[] } = {}): Observation {
    const only = opts.components && new Set(opts.components.map((c) => c.id));
    const entities: Observation['entities'] = {};
    const hidden: EntityId[] = [];
    for (const [id, e] of this.entities) {
      if (opts.entityIds && !opts.entityIds.includes(id)) continue;
      const comps: Record<string, unknown> = {};
      for (const [name, { value }] of e.components) if (!only || only.has(name)) comps[name] = value;
      entities[id] = comps;
      if (e.hidden) hidden.push(id);
    }
    return structuredClone({ frame: this._frame, simTimeMs: (this._frame * 1000) / this.tickRate, entities, hidden });
  }

  /**
   * Hash FNV-1a de um JSON canônico do estado (RFC-001 §14): entidades em ordem
   * de spawn, componentes em ordem de inclusão, campos na ordem do schema.
   */
  hash(): string {
    return fnv1a(JSON.stringify(this.observe())).toString(16).padStart(8, '0');
  }

  // ---------- interno ----------

  private command(c: Command): void {
    if (this.pending) this.pending.push(c);
    else this.apply(c);
  }

  private apply(c: Command): void {
    switch (c.kind) {
      case 'spawn': {
        const components = new Map(c.components.map((init) => [init.component.id, { def: init.component, value: structuredClone(init.value) }]));
        this.entities.set(c.id, { components, hidden: c.hidden });
        return;
      }
      case 'despawn': {
        // Filhos (`pai/nome`) saem junto. Despawn repetido no mesmo stage é ignorado.
        for (const id of [...this.entities.keys()]) if (id === c.id || id.startsWith(`${c.id}/`)) this.entities.delete(id);
        return;
      }
      case 'add': {
        const e = this.entities.get(c.id);
        if (!e) return; // despawnado antes no mesmo stage
        if (e.components.has(c.init.component.id)) throw new Error(`entity '${c.id}' already has ${c.init.component.id}`);
        e.components.set(c.init.component.id, { def: c.init.component, value: structuredClone(c.init.value) });
        return;
      }
      case 'remove':
        this.entities.get(c.id)?.components.delete(c.component);
        return;
    }
  }

  private require(id: EntityId): EntityData {
    const e = this.entities.get(id);
    if (!e) throw new Error(`entity '${id}' does not exist`);
    return e;
  }

  private ref(id: EntityId): EntityRef {
    const world = this;
    const data = () => world.require(id);
    const get = (c: ComponentDef<any>) => {
      const slot = data().components.get(c.id);
      if (!slot) throw new Error(`entity '${id}' has no ${c.id}`);
      return slot.value;
    };
    return {
      id,
      get visible() { return !data().hidden; },
      has: (c) => data().components.has(c.id),
      read: (c) => get(c),
      write: (c) => {
        const value = get(c);
        world.written?.push({ id, def: c });
        return value;
      },
      add: (init) => { data(); world.command({ kind: 'add', id, init }); },
      remove: (c) => { data(); world.command({ kind: 'remove', id, component: c.id }); },
      child: (name) => world.entity(`${id}/${name}`),
      spawnChild: (name, components) => world.spawn(`${id}/${name}`, components),
      show: () => { data().hidden = false; },
      hide: () => { data().hidden = true; },
    };
  }
}
