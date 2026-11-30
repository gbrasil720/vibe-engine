export type EntityId = string;
export type Components = Record<string, unknown>;

export interface WorldEvent {
  name: string;
  frame: number;
  payload: unknown;
}

export interface System {
  id: string;
  update(world: World, dt: number): void;
}

export interface Observation {
  frame: number;
  simTimeMs: number;
  entities: Array<{ id: EntityId; components: Components }>;
  events: WorldEvent[];
}

/**
 * Headless simulation world. It only advances through `step()`: there is no
 * internal loop, so it is "paused" by default. Real-time loops, pause/resume
 * and sessions belong to the Runtime Controller (Fase 2).
 */
export class World {
  readonly tickRate: number;
  readonly fixedDt: number;
  private _frame = 0;
  private readonly entities = new Map<EntityId, Components>();
  private readonly systems: System[] = [];
  // shortcut: unbounded event log, add a ring buffer/limit when sessions run long (Fase 2).
  private readonly events: WorldEvent[] = [];

  constructor(opts: { tickRate?: number } = {}) {
    this.tickRate = opts.tickRate ?? 60;
    if (!Number.isInteger(this.tickRate) || this.tickRate <= 0) {
      throw new RangeError(`tickRate must be a positive integer, got ${this.tickRate}`);
    }
    this.fixedDt = 1 / this.tickRate;
  }

  get frame(): number {
    return this._frame;
  }

  spawn(id: EntityId, components: Components = {}): EntityId {
    if (this.entities.has(id)) throw new Error(`Entity "${id}" already exists`);
    this.entities.set(id, { ...components });
    return id;
  }

  despawn(id: EntityId): void {
    this.entities.delete(id);
  }

  get<T = unknown>(id: EntityId, component: string): T | undefined {
    return this.entities.get(id)?.[component] as T | undefined;
  }

  set(id: EntityId, component: string, value: unknown): void {
    const e = this.entities.get(id);
    if (!e) throw new Error(`Entity "${id}" does not exist`);
    e[component] = value;
  }

  /** Entities that have every listed component, in spawn order (stable). */
  query(...components: string[]): Array<[EntityId, Components]> {
    const out: Array<[EntityId, Components]> = [];
    for (const [id, c] of this.entities) {
      if (components.every((name) => name in c)) out.push([id, c]);
    }
    return out;
  }

  addSystem(system: System): void {
    if (this.systems.some((s) => s.id === system.id)) {
      throw new Error(`System "${system.id}" already registered`);
    }
    this.systems.push(system);
  }

  emit(name: string, payload: unknown = null): void {
    this.events.push({ name, frame: this._frame, payload });
  }

  /** Advance exactly `frames` fixed ticks. Returns the new frame. */
  step(frames = 1): number {
    if (!Number.isInteger(frames) || frames < 0) {
      throw new RangeError(`frames must be a non-negative integer, got ${frames}`);
    }
    for (let i = 0; i < frames; i++) {
      this._frame++;
      for (const s of this.systems) s.update(this, this.fixedDt);
    }
    return this._frame;
  }

  /** Detached snapshot: mutating the result never touches the world. */
  observe(opts: { entityIds?: EntityId[]; sinceFrame?: number } = {}): Observation {
    const ids = opts.entityIds ?? [...this.entities.keys()];
    const since = opts.sinceFrame ?? 0;
    return structuredClone({
      frame: this._frame,
      simTimeMs: (this._frame * 1000) / this.tickRate,
      entities: ids.flatMap((id) => {
        const components = this.entities.get(id);
        return components ? [{ id, components }] : [];
      }),
      events: this.events.filter((e) => e.frame >= since),
    });
  }
}
