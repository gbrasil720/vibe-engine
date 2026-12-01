/**
 * `gameTest`: teste de gameplay headless sobre `node:test` (#36).
 *
 * `game` abre o projeto do arquivo de teste (sobe até achar `vibe.config.ts`),
 * nada avança sem `step`/`hold`/`until`, e uma falha sai com tick, cena, seed,
 * os últimos inputs e eventos — o suficiente para saber o que mudou.
 */
import { test, type TestContext } from 'node:test';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { getCallSites } from 'node:util';
import type { EntityId, EntityRef, EventDef, InputValue, SaveStore, World } from '@vibe-engine/core';
import { CONFIG_FILE, openScene } from './project.ts';

export interface GameEvent<P = unknown> {
  frame: number;
  name: string;
  payload: P;
}

export interface Game {
  /** Abre a cena pausada no frame 0. Padrão: `startScene` do config, seed 1. */
  start(opts?: { scene?: string; seed?: number; saves?: SaveStore }): Promise<World>;
  /** O `World` aberto (lança antes de `start`). */
  readonly world: World;
  readonly frame: number;
  /** Avança N ticks fixos e guarda os eventos emitidos. */
  step(frames?: number): void;
  entity(id: EntityId): EntityRef;
  /** Eventos emitidos desde `start`, em ordem; por definição ou nome. */
  events<P>(event: EventDef<P> | string): GameEvent<P>[];
  /** Avança tick a tick até `pred` ser verdade; falha com o tick se passar de `maxFrames`. */
  until(pred: () => boolean, opts: { maxFrames: number }): void;
  readonly input: {
    set(action: string, value: InputValue, player?: string): void;
    /** Aperta por 1 tick (pressed no próximo tick). */
    press(action: string, player?: string): void;
    /** Segura `value` por N ticks (ou até `until`) e solta (false / 0 / [0, 0]). */
    hold(action: string, value: InputValue, opts: { frames: number } | { until: () => boolean; maxFrames: number }, player?: string): void;
  };
}

export type GameTestFn = (ctx: { game: Game; t: TestContext }) => void | Promise<void>;

/** Como `test` do `node:test`, com `game` pronto. `root` sobrescreve a pasta do projeto. */
export function gameTest(name: string, fn: GameTestFn, opts: { root?: string; timeout?: number; skip?: boolean; only?: boolean } = {}): void {
  const root = opts.root ?? projectRootOf(callerFile());
  test(name, { ...(opts.timeout !== undefined && { timeout: opts.timeout }), ...(opts.skip && { skip: true }), ...(opts.only && { only: true }) }, async (t) => {
    const game = createGame(root);
    try {
      await fn({ game, t });
    } catch (err) {
      throw withContext(err, game);
    }
  });
}

export function createGame(root: string): Game & { context(): string } {
  let world: World | null = null;
  let scene = '';
  let seed = 1;
  const log: GameEvent[] = [];
  const w = () => {
    if (!world) throw new Error('game.start() first: the game is not open');
    return world;
  };
  const step = (frames = 1) => {
    const wd = w();
    for (let i = 0; i < frames; i++) {
      const from = wd.frame;
      wd.step(1);
      for (const e of wd.observe({ entityIds: [], sinceFrame: from }).events) log.push({ frame: e.frame, name: e.name, payload: e.payload });
    }
  };
  const until = (pred: () => boolean, { maxFrames }: { maxFrames: number }) => {
    const start = w().frame;
    for (let i = 0; i < maxFrames; i++) {
      if (pred()) return;
      step(1);
    }
    if (!pred()) throw new Error(`until: condition still false after ${maxFrames} ticks (from tick ${start} to ${w().frame})`);
  };
  return {
    async start(opts = {}) {
      seed = opts.seed ?? 1;
      world = await openScene(root, { seed, ...(opts.scene !== undefined && { scene: opts.scene }), ...(opts.saves && { saves: opts.saves }) });
      scene = world.sceneControl.id ?? '';
      log.length = 0;
      return world;
    },
    get world() {
      return w();
    },
    get frame() {
      return w().frame;
    },
    step,
    until,
    entity: (id) => w().entity(id),
    events: <P>(event: EventDef<P> | string) => {
      const name = typeof event === 'string' ? event : event.id;
      return log.filter((e) => e.name === name) as GameEvent<P>[];
    },
    input: {
      set: (action, value, player) => w().input.set(action, value, player),
      press: (action, player) => w().input.press(action, player),
      hold(action, value, opts, player) {
        w().input.set(action, value, player);
        if ('frames' in opts) step(opts.frames);
        else until(opts.until, { maxFrames: opts.maxFrames });
        w().input.set(action, typeof value === 'boolean' ? false : Array.isArray(value) ? [0, 0] : 0, player);
      },
    },
    context() {
      if (!world) return 'game not started';
      const inputs = world.input.recorded().slice(-5).map((c) => `${c.action}=${JSON.stringify(c.value)}@${c.frame}`).join(', ') || 'none';
      const events = log.slice(-5).map((e) => `${e.name}@${e.frame}`).join(', ') || 'none';
      return `at tick ${world.frame} (scene ${scene || world.sceneControl.id}, seed ${seed})\n  last inputs: ${inputs}\n  last events: ${events}`;
    },
  };
}

function withContext(err: unknown, game: ReturnType<typeof createGame>): unknown {
  if (!(err instanceof Error)) return err;
  const extra = `\n  ${game.context()}`;
  const before = err.message;
  try {
    err.message = before + extra;
    if (err.stack) err.stack = err.stack.replace(before, err.message);
  } catch {
    return new Error(before + extra, { cause: err });
  }
  return err;
}

function callerFile(): string {
  const self = fileURLToPath(import.meta.url);
  for (const site of getCallSites()) {
    const file = site.scriptName.startsWith('file:') ? fileURLToPath(site.scriptName) : site.scriptName;
    if (file && file !== self && !file.startsWith('node:')) return file;
  }
  return process.cwd();
}

function projectRootOf(file: string): string {
  for (let dir = dirname(file); ; dir = dirname(dir)) {
    if (existsSync(join(dir, CONFIG_FILE))) return dir;
    if (dirname(dir) === dir) return process.cwd();
  }
}
