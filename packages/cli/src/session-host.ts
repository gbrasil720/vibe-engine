/**
 * Sessão viva (#31, #33, #34): um World do projeto, parado no tick 0, que só
 * anda com `step` (ou `resume`, em tempo real). Toda resposta leva `frame` e
 * `revision`; quem manda `revision` antiga num comando que muda o estado recebe
 * `session-revision-stale` em vez de agir sobre um estado que não viu.
 *
 * Roda no processo da sessão (`session-daemon.ts`); os testes chamam direto.
 */
import { join, resolve } from 'node:path';
import { LOCAL_PLAYER, type InputChange, type InputValue, type World } from '@vibe-engine/core';
import { CliError } from './registry.ts';
import { createWorld, loadProject, type Project } from './project.ts';
import { withSource } from './source.ts';
import { fileSaveStore } from './save-store.ts';
import { pickScene } from './run.ts';
import { createRecorder, writeRun, type Recorder } from './artifacts.ts';
import { randomUUID } from 'node:crypto';

export const PROTOCOL_VERSION = 1;

/** O que `.vibe/sessions/<id>.json` guarda: como achar e falar com a sessão. */
export interface SessionFile {
  id: string;
  pid: number;
  port: number;
  token: string;
  scene: string;
  seed: number;
  startedAt: string;
}

export const sessionsDir = (root: string) => join(root, '.vibe', 'sessions');

export interface SessionOptions {
  id: string;
  root: string;
  scene?: string;
  seed?: number;
  saveDir?: string;
  /** Chamado depois de cada tick; lança `limit-exceeded` quando o limite da sessão acaba (#43). */
  check?: (frame: number) => void;
}

export interface SessionEvent {
  frame: number;
  name: string;
  payload: unknown;
}

export interface SessionHost {
  call(method: string, payload: Record<string, unknown>): Promise<object>;
  close(): void;
}

/** Eventos guardados pela sessão (os mais antigos saem primeiro). */
const EVENT_LOG_MAX = 5000;
const MUTATING = new Set(['step', 'resume', 'reset', 'input']);

export async function createSessionHost(opts: SessionOptions): Promise<SessionHost> {
  const project = await loadProject(opts.root);
  let seed = opts.seed ?? 1;
  let scene = '';
  let world: World = null as unknown as World;
  let revision = 0;
  let timer: ReturnType<typeof setInterval> | null = null;
  let lastError: { frame: number; message: string; source?: string } | null = null;
  const log: SessionEvent[] = [];
  let rec: Recorder | null = null;

  const fail = (err: unknown): never => {
    const e = err as Error;
    const src = withSource(e, opts.root);
    lastError = { frame: world.frame, message: e.message, ...src };
    throw new CliError('world-error', e.message, { detail: { frame: world.frame }, ...src, hint: 'fix the file in source, then `vibe session reset` (the state is inconsistent after an error)' });
  };

  async function open(nextScene: string | undefined, nextSeed: number) {
    const w = await createWorld(project as Project, nextSeed, opts.saveDir ? { saves: fileSaveStore(resolve(opts.root, opts.saveDir)) } : {});
    const s = pickScene(w, nextScene ?? project.config.startScene);
    world = w;
    seed = nextSeed;
    scene = s;
    log.length = 0;
    lastError = null;
    rec?.stop();
    rec = null;
    await world.start(s).catch(fail);
    rec = createRecorder(world);
  }

  function step(frames: number) {
    for (let i = 0; i < frames; i++) {
      const from = world.frame;
      try {
        world.step(1);
      } catch (err) {
        revision++;
        fail(err);
      }
      for (const e of world.observe({ entityIds: [], sinceFrame: from }).events) log.push({ frame: e.frame, name: e.name, payload: e.payload });
      rec?.afterStep();
      try {
        opts.check?.(world.frame);
      } catch (err) {
        revision++;
        lastError = { frame: world.frame, message: (err as Error).message };
        throw err;
      }
    }
    if (log.length > EVENT_LOG_MAX) log.splice(0, log.length - EVENT_LOG_MAX);
    revision++;
  }

  const pause = () => {
    if (timer) clearInterval(timer);
    timer = null;
  };

  const head = () => ({ session: opts.id, frame: world.frame, revision });
  const status = () => ({
    ...head(),
    scene: world.sceneControl.id ?? scene,
    seed,
    running: timer !== null,
    simTimeMs: (world.frame * 1000) / world.tickRate,
    tickRate: world.tickRate,
    hash: world.hash(),
    entities: Object.keys(world.observe({ components: [] }).entities).length,
    error: lastError,
  });

  await open(opts.scene, seed);

  const methods: Record<string, (p: Record<string, unknown>) => object | Promise<object>> = {
    status,
    step(p) {
      if (timer) throw new CliError('session-running', 'the session is running in real time', { hint: 'vibe session pause, then step' });
      const frames = p.frames ?? 1;
      if (!Number.isInteger(frames) || (frames as number) < 0) throw new CliError('usage', `frames must be a non-negative integer, got ${frames}`, { expected: 'integer >= 0' });
      const from = world.frame;
      step(frames as number);
      const counts: Record<string, number> = {};
      for (const e of log) if (e.frame >= from) counts[e.name] = (counts[e.name] ?? 0) + 1;
      return { ...status(), stepped: frames, events: counts };
    },
    pause() {
      pause();
      return status();
    },
    resume() {
      if (!timer) {
        timer = setInterval(() => {
          try {
            step(1);
          } catch {
            pause(); // o erro fica em `status().error`
          }
        }, 1000 / world.tickRate);
      }
      return status();
    },
    async reset(p) {
      pause();
      if (p.seed !== undefined && !Number.isInteger(p.seed)) throw new CliError('usage', `seed must be an integer, got ${p.seed}`, { expected: 'integer' });
      await open((p.scene as string | undefined) ?? scene, (p.seed as number | undefined) ?? seed);
      revision++;
      return status();
    },
    input(p) {
      const changes = Array.isArray(p.changes) ? toChanges(p.changes) : single(p);
      for (const c of changes) {
        checkValue(c.action, c.value);
        if (c.frame < world.frame) throw new CliError('input-invalid', `change for tick ${c.frame} is in the past (session is at tick ${world.frame})`, { expected: `frame >= ${world.frame}` });
      }
      world.input.schedule(changes);
      revision++;
      return { ...head(), scheduled: changes };
    },
    query(p) {
      const want = list(p.with);
      const all = Object.entries(world.observe({}).entities).filter(([, comps]) => want.every((c) => c in comps));
      const offset = Number(p.cursor ?? 0);
      const limit = Number(p.limit ?? 50);
      if (!Number.isInteger(offset) || offset < 0) throw new CliError('usage', `cursor must come from a previous query, got '${p.cursor}'`);
      const page = all.slice(offset, offset + limit).map(([id, comps]) => ({ id, components: Object.keys(comps) }));
      const next = offset + limit < all.length ? String(offset + limit) : null;
      return { ...head(), total: all.length, entities: page, next };
    },
    inspect(p) {
      const id = String(p.entity ?? '');
      const obs = world.observe({ entityIds: [id] });
      const comps = obs.entities[id];
      if (!comps) {
        const ids = Object.keys(world.observe({ components: [] }).entities);
        throw new CliError('entity-not-found', `entity '${id}' does not exist at tick ${world.frame}`, { detail: { entities: ids.slice(0, 20), total: ids.length }, hint: 'vibe session query lists entity ids' });
      }
      const only = list(p.components);
      const components = only.length ? Object.fromEntries(Object.entries(comps).filter(([c]) => only.includes(c))) : comps;
      return { ...head(), entity: id, hidden: obs.hidden.includes(id), components };
    },
    events(p) {
      const since = Number(p.since ?? 0);
      const filters = list(p.filter);
      const limit = Number(p.limit ?? 100);
      const match = (name: string) => !filters.length || filters.some((f) => (f.endsWith('*') ? name.startsWith(f.slice(0, -1)) : name === f));
      const found = log.filter((e) => e.frame >= since && match(e.name));
      return { ...head(), total: found.length, oldest: log[0]?.frame ?? null, events: found.slice(-limit) };
    },
    save(p) {
      if (typeof p.error === 'string') lastError = { frame: world.frame, message: p.error };
      const runId = `r_${randomUUID().slice(0, 8)}`;
      const artifacts = writeRun(opts.root, { runId, kind: 'session', project: project.config.name ?? '', scene, seed, frames: world.frame, hash: world.hash(), status: lastError ? 'error' : 'passed', ...(lastError && { error: lastError }), ...(opts.saveDir ? { saveDir: opts.saveDir } : {}) }, { recorder: rec!, world, inputs: world.input.recorded() });
      return { ...head(), runId, artifacts };
    },
    state(p) {
      const obs = world.observe({});
      return { ...head(), scene: obs.scene, states: obs.states, resources: obs.resources, inputs: world.input.recorded().slice(-Number(p.inputs ?? 20)) };
    },
  };

  function single(p: Record<string, unknown>): InputChange[] {
    const action = String(p.action ?? '');
    const player = (p.player as string | undefined) ?? LOCAL_PLAYER;
    const at = p.at === undefined ? world.frame : Number(p.at);
    if (!Number.isInteger(at)) throw new CliError('usage', `at must be a tick number, got ${p.at}`);
    const spec = actionSpec(action);
    if (p.press) {
      if (spec.type !== 'button') throw new CliError('input-invalid', `'${action}' is a ${spec.type}; only buttons can be pressed`, { expected: 'a value instead of --press' });
      return [{ frame: at, player, action, value: true }, { frame: at + 1, player, action, value: false }];
    }
    if (p.value === undefined) throw new CliError('usage', `input '${action}' needs a value or --press`, { expected: spec.type === 'button' ? 'true | false' : spec.type === 'vector2' ? '[x,y]' : 'a number' });
    const value = p.value as InputValue;
    const out: InputChange[] = [{ frame: at, player, action, value }];
    if (p.frames !== undefined) {
      const n = Number(p.frames);
      if (!Number.isInteger(n) || n < 1) throw new CliError('usage', `frames must be a positive integer, got ${p.frames}`);
      out.push({ frame: at + n, player, action, value: spec.type === 'button' ? false : spec.type === 'vector2' ? [0, 0] : 0 });
    }
    return out;
  }

  function actionSpec(action: string) {
    const spec = world.inputMap?.actions[action];
    if (!spec) throw new CliError('input-invalid', `unknown action '${action}'`, { expected: 'an action declared in defineInput', detail: { actions: Object.keys(world.inputMap?.actions ?? {}) } });
    return spec;
  }

  function checkValue(action: string, value: InputValue) {
    const { type } = actionSpec(action);
    const ok = type === 'button' ? typeof value === 'boolean' : type === 'vector2' ? Array.isArray(value) && value.length === 2 && value.every((n) => typeof n === 'number') : typeof value === 'number';
    if (!ok) throw new CliError('input-invalid', `'${action}' is a ${type}, got ${JSON.stringify(value)}`, { expected: type === 'button' ? 'true | false' : type === 'vector2' ? '[x,y]' : 'a number' });
  }

  return {
    async call(method, payload) {
      const fn = methods[method];
      if (!fn) throw new CliError('usage', `unknown session method '${method}'`, { expected: Object.keys(methods).join(' | ') });
      if (MUTATING.has(method) && payload.revision !== undefined && payload.revision !== revision) {
        throw new CliError('session-revision-stale', `revision ${payload.revision} is old; the session is at revision ${revision} (tick ${world.frame})`, { detail: head(), hint: 'vibe session status, look at the new state, then retry with its revision' });
      }
      return fn(payload);
    },
    close() {
      pause();
      rec?.stop();
    },
  };
}

function toChanges(raw: unknown[]): InputChange[] {
  return raw.map((c: any, i) => {
    const ok = c && typeof c === 'object' && Number.isInteger(c.frame) && c.frame >= 0 && typeof c.action === 'string' && 'value' in c && (c.player === undefined || typeof c.player === 'string');
    if (!ok) throw new CliError('input-invalid', `changes[${i}] is not a valid change`, { expected: '{ frame: integer >= 0, action: string, value, player?: string }', detail: { index: i, got: c } });
    return { frame: c.frame, action: c.action, value: c.value, player: c.player ?? LOCAL_PLAYER };
  });
}

const list = (v: unknown) => (v === undefined || v === null || v === '' ? [] : String(v).split(',').map((s) => s.trim()).filter(Boolean));
