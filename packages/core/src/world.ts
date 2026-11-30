/**
 * World headless (RFC-001 §4–§6, §13–§14). Só avança por `step()`: não tem
 * loop próprio. Loop em tempo real, sessões e pause de debug são do Runtime
 * Controller (Fase 2).
 */
import type { ComponentDef, ComponentInit } from './component.ts';
import { orderSystems, TICK_STAGES, type Stage, type SystemDef } from './system.ts';
import { fnv1a, systemRandom, type SeededRandom } from './random.ts';
import { jsonProblem, type EventDef, type ListenerDef } from './event.ts';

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

export interface ListenerContext {
  world: World;
  emit<P>(event: EventDef<P>, payload: P): void;
  time: { tick: number; dt: number; elapsed: number };
  random: SeededRandom;
}

export interface SystemContext {
  world: World;
  entities: EntityRef[];
  events: { read<P>(event: EventDef<P>): readonly P[] };
  emit<P>(event: EventDef<P>, payload: P): void;
  time: { tick: number; dt: number; elapsed: number; sinceLastRun: number };
  random: SeededRandom;
}

export interface EventRecord {
  frame: number;
  name: string;
  payload: unknown;
  /** Id do system ou listener que emitiu. */
  by: string;
  /** Listeners que trataram o evento, em ordem. */
  heardBy: string[];
}

/** Cadeia máxima evento → listener → evento (RFC-001 §7). Passar disso é quase sempre um loop. */
const MAX_EVENT_DEPTH = 8;

export interface Observation {
  /** Número do tick de simulação (não é frame de render). */
  frame: number;
  simTimeMs: number;
  entities: Record<EntityId, Record<string, unknown>>;
  hidden: EntityId[];
  /** Eventos na janela de retenção, a partir de `sinceFrame`. */
  events: EventRecord[];
}

interface LoggedEvent extends EventRecord {
  seq: number;
  depth: number;
  chain: string[];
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
  private listeners: ListenerDef[] = [];
  private handlers = new Map<string, Array<{ listener: string; handler: ListenerDef['handlers'][number]['handler'] }>>();
  private readonly eventRetentionTicks: number;
  private readonly eventLog: LoggedEvent[] = [];
  private seq = 0;
  /** Último `seq` já entregue a cada system (cursor de `events.read`). */
  private readonly cursors = new Map<string, number>();
  /** Eventos emitidos no stage em execução: os listeners os tratam no fim do stage. */
  private stageEvents: LoggedEvent[] | null = null;
  private emitter: { by: string; depth: number; chain: string[] } | null = null;
  /** Fila de comandos estruturais enquanto um stage roda; null = fora de stage (aplica na hora). */
  private pending: Command[] | null = null;
  /** Componentes escritos pelo system em execução, para validar depois dele. */
  private written: Array<{ id: EntityId; def: ComponentDef<any> }> | null = null;

  constructor(opts: { tickRate?: number; seed?: number; eventRetentionTicks?: number } = {}) {
    this.tickRate = opts.tickRate ?? 60;
    if (!Number.isInteger(this.tickRate) || this.tickRate <= 0) throw new RangeError(`tickRate must be a positive integer, got ${this.tickRate}`);
    this.seed = opts.seed ?? 1;
    if (!Number.isInteger(this.seed)) throw new RangeError(`seed must be an integer, got ${this.seed}`);
    this.dt = 1 / this.tickRate;
    this.eventRetentionTicks = opts.eventRetentionTicks ?? 600;
    if (!Number.isInteger(this.eventRetentionTicks) || this.eventRetentionTicks < 1) throw new RangeError(`eventRetentionTicks must be a positive integer, got ${this.eventRetentionTicks}`);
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

  /** Listeners rodam no fim do stage, nesta ordem (lista), e na ordem dos `on(...)` de cada um. */
  addListeners(listeners: ListenerDef[]): void {
    const ids = new Set(this.listeners.map((l) => l.id));
    for (const l of listeners) {
      if (ids.has(l.id)) throw new Error(`listener '${l.id}' registered twice`);
      ids.add(l.id);
    }
    this.listeners = [...this.listeners, ...listeners];
    this.handlers = new Map();
    for (const l of this.listeners) {
      for (const { event, handler } of l.handlers) {
        const list = this.handlers.get(event.id) ?? [];
        list.push({ listener: l.id, handler });
        this.handlers.set(event.id, list);
      }
    }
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
    this.stageEvents = [];
    try {
      for (const system of this.schedule.get(stage) ?? []) {
        if (!this.due(system)) continue;
        const last = this.lastRun.get(system.id) ?? -1;
        // events.read entrega o que foi emitido entre a execução anterior e o início desta.
        const from = this.cursors.get(system.id) ?? 0;
        const until = this.seq;
        const reads = new Set(system.reads.map((e) => e.id));
        const ctx: SystemContext = {
          world: this,
          entities: this.query(...system.query),
          events: {
            read: <P>(event: EventDef<P>) => {
              if (!reads.has(event.id)) throw new Error(`reads '${event.id}' without declaring it in reads: [...]`);
              return this.eventLog.filter((e) => e.name === event.id && e.seq > from && e.seq <= until).map((e) => e.payload as P);
            },
          },
          emit: (event, payload) => this.emit(event, payload),
          time: { tick: this._frame, dt: this.dt, elapsed: this._frame * this.dt, sinceLastRun: (this._frame - last) * this.dt },
          random: systemRandom(this.seed, system.id, this._frame),
        };
        this.written = [];
        this.emitter = { by: system.id, depth: 0, chain: [] };
        try {
          system.update(ctx);
        } catch (err) {
          throw new Error(`system '${system.id}' (${stage}, tick ${this._frame}) failed: ${(err as Error).message}`, { cause: err });
        } finally {
          this.emitter = null;
        }
        if (system.reads.length > 0) this.cursors.set(system.id, until);
        for (const w of this.written) {
          const value = this.entities.get(w.id)?.components.get(w.def.id)?.value;
          const problem = w.def.check(value);
          if (problem) throw new Error(`system '${system.id}' wrote invalid ${w.def.id} on '${w.id}': ${problem}`);
        }
        this.written = null;
        this.lastRun.set(system.id, this._frame);
      }
      this.runListeners(stage);
      const commands = this.pending;
      this.pending = null;
      for (const c of commands) this.apply(c);
    } finally {
      this.pending = null;
      this.written = null;
      this.stageEvents = null;
      this.emitter = null;
    }
    this.pruneEvents();
  }

  private emit<P>(event: EventDef<P>, payload: P): void {
    const from = this.emitter;
    if (!from || !this.stageEvents) throw new Error(`emit('${event.id}') outside a system or listener`);
    const problem = jsonProblem(payload, `${event.id} payload`);
    if (problem) throw new Error(problem);
    if (from.depth >= MAX_EVENT_DEPTH) throw new Error(`event chain deeper than ${MAX_EVENT_DEPTH} (loop?): ${[...from.chain, event.id].join(' → ')}`);
    const record: LoggedEvent = {
      seq: ++this.seq, frame: this._frame, name: event.id, payload: structuredClone(payload),
      by: from.by, heardBy: [], depth: from.depth, chain: [...from.chain, event.id],
    };
    this.eventLog.push(record);
    this.stageEvents.push(record);
  }

  private runListeners(stage: Stage): void {
    const queue = this.stageEvents!;
    const randoms = new Map<string, SeededRandom>();
    // A fila cresce se listeners emitirem: eles são tratados na mesma passada.
    for (let i = 0; i < queue.length; i++) {
      const ev = queue[i]!;
      for (const { listener, handler } of this.handlers.get(ev.name) ?? []) {
        let random = randoms.get(listener);
        if (!random) randoms.set(listener, (random = systemRandom(this.seed, listener, this._frame)));
        this.emitter = { by: listener, depth: ev.depth + 1, chain: ev.chain };
        try {
          handler(structuredClone(ev.payload), {
            world: this,
            emit: (event, payload) => this.emit(event, payload),
            time: { tick: this._frame, dt: this.dt, elapsed: this._frame * this.dt },
            random,
          });
        } catch (err) {
          throw new Error(`listener '${listener}' on '${ev.name}' (${stage}, tick ${this._frame}) failed: ${(err as Error).message}`, { cause: err });
        } finally {
          this.emitter = null;
        }
        ev.heardBy.push(listener);
      }
    }
  }

  /** Descarta eventos fora da janela, mas nunca um que algum system ainda não leu. */
  private pruneEvents(): void {
    const oldestFrame = this._frame - this.eventRetentionTicks + 1; // guarda os últimos N ticks, contando o atual
    let unread = Infinity;
    for (const s of this.systems) if (s.reads.length > 0) unread = Math.min(unread, this.cursors.get(s.id) ?? 0);
    let drop = 0;
    while (drop < this.eventLog.length && this.eventLog[drop]!.frame < oldestFrame && this.eventLog[drop]!.seq <= unread) drop++;
    if (drop > 0) this.eventLog.splice(0, drop);
  }

  private due(system: SystemDef): boolean {
    if (!system.every) return true;
    const ticks = 'ticks' in system.every ? system.every.ticks : Math.round(system.every.seconds * this.tickRate);
    if (!Number.isInteger(ticks) || ticks < 1) throw new Error(`system '${system.id}': every must be at least 1 tick`);
    return (this._frame + 1) % ticks === 0;
  }

  // ---------- observação ----------

  /** Cópia desligada do estado: mexer no resultado nunca altera o world. */
  observe(opts: { entityIds?: EntityId[]; components?: ComponentDef<any>[]; sinceFrame?: number } = {}): Observation {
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
    const since = opts.sinceFrame ?? 0;
    const events = this.eventLog.filter((e) => e.frame >= since).map(({ frame, name, payload, by, heardBy }) => ({ frame, name, payload, by, heardBy }));
    return structuredClone({ frame: this._frame, simTimeMs: (this._frame * 1000) / this.tickRate, entities, hidden, events });
  }

  /**
   * Hash FNV-1a de um JSON canônico do estado (RFC-001 §14): entidades em ordem
   * de spawn, componentes em ordem de inclusão, campos na ordem do schema.
   */
  hash(): string {
    const { frame, entities, hidden } = this.observe(); // eventos ficam fora: o hash é de estado
    return fnv1a(JSON.stringify({ frame, entities, hidden })).toString(16).padStart(8, '0');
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
