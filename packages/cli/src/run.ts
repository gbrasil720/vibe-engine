/**
 * `vibe run --headless`: roda uma cena no Node, sem renderer, e devolve estado,
 * contagem de eventos, hash e tempo por tick.
 */
import { readFileSync } from 'node:fs';
import { relative, resolve } from 'node:path';
import { randomUUID } from 'node:crypto';
import { LOCAL_PLAYER, type InputChange, type World } from '@vibe-engine/core';
import { CliError, defineCommand, type FlagValues } from './registry.ts';
import { PROJECT_ERRORS, createWorld, loadProject } from './project.ts';
import { withSource } from './source.ts';
import { fileSaveStore } from './save-store.ts';
import { createRecorder, writeRun } from './artifacts.ts';
import { LIMIT_ERRORS, limitFlags, resolveLimits, startBudget, type Budget } from './limits.ts';
import type { Project } from './project.ts';

export interface RunOutput {
  runId: string;
  scene: string;
  seed: number;
  frames: number;
  simTimeMs: number;
  hash: string;
  events: Record<string, number>;
  entities: Record<string, Record<string, unknown>>;
  metrics: { tickMs: { p50: number; p95: number; max: number } };
  /** Pasta com run.json, events, logs, inputs e trace (null com --no-artifacts). */
  artifacts: string | null;
}

export const run = defineCommand<RunOutput>({
  name: 'run',
  capability: 'run',
  summary: 'Run a scene for N ticks without a screen and print state, event counts and the state hash',
  flags: {
    headless: { type: 'boolean', default: true, doc: 'run without a renderer (the only mode today; the preview is `vibe dev`, #27)' },
    scene: { type: 'string', doc: 'scene id (file name without .scene.ts); default: startScene in vibe.config.ts, or the only scene' },
    frames: { type: 'number', default: 600, doc: 'ticks to simulate' },
    seed: { type: 'number', default: 1, doc: 'session seed (same seed + same inputs = same hash)' },
    inputs: { type: 'string', doc: 'JSON file with [{ frame, action, value, player? }] (the format of world.input.recorded())' },
    entities: { type: 'string', doc: 'comma-separated entity ids to include in the output (default: all)' },
    components: { type: 'string', doc: 'comma-separated component ids to include in the output (default: all)' },
    'save-dir': { type: 'string', writes: true, doc: 'read and write saves as files in this folder (default: in memory, nothing persists)' },
    artifacts: { type: 'boolean', default: true, doc: 'write .vibe/runs/<runId>/ (run.json, events, logs, inputs, trace for vibe replay); --no-artifacts skips it' },
    ...limitFlags('run'),
  },
  output: {
    runId: 'id of this run',
    scene: 'scene that ran',
    seed: 'seed used',
    frames: 'ticks simulated',
    simTimeMs: 'simulated time in ms',
    hash: 'FNV-1a hash of the final state (RFC-001 §14)',
    events: 'count of each event name emitted during the run',
    entities: 'final state: entity id → component id → value',
    'metrics.tickMs': 'wall time per tick in ms: p50, p95, max',
    artifacts: 'folder with run.json, events.ndjson, logs.ndjson (console of the game), inputs.json and trace.json; replay with vibe replay <runId>',
  },
  errors: {
    ...PROJECT_ERRORS,
    'scene-not-found': 'the scene id is not registered (or --scene is missing with several scenes)',
    'inputs-invalid': 'the inputs file is missing, is not JSON or has an invalid change',
    'world-error': 'a system, listener or scene setup threw; source points at the game file',
    ...LIMIT_ERRORS,
  },

  async run({ flags, io }) {
    const frames = flags.frames as number;
    const seed = flags.seed as number;
    if (!Number.isInteger(frames) || frames < 0) throw new CliError('usage', `--frames must be a non-negative integer, got ${frames}`, { expected: 'integer >= 0' });
    if (!Number.isInteger(seed)) throw new CliError('usage', `--seed must be an integer, got ${seed}`, { expected: 'integer' });

    const project = await loadProject(io.cwd);
    const budget = startBudget(resolveLimits('run', flags, project.config, io.agent), io.cwd, 'run');
    try {
      return await simulate(project, budget, frames, seed, flags, io);
    } finally {
      budget.stop();
    }
  },

  human(out) {
    const events = Object.entries(out.events).map(([n, c]) => `${n} ${c}`).join(', ') || 'none';
    return [
      `${out.scene} · ${out.frames} ticks (${(out.simTimeMs / 1000).toFixed(1)} s simulated) · seed ${out.seed} · hash ${out.hash}`,
      `events: ${events}`,
      `entities: ${Object.keys(out.entities).length}`,
      `tick ms: p50 ${out.metrics.tickMs.p50} · p95 ${out.metrics.tickMs.p95} · max ${out.metrics.tickMs.max}`,
      ...(out.artifacts ? [`artifacts: ${out.artifacts} (vibe replay ${out.runId})`] : []),
    ].join('\n');
  },
});

async function simulate(project: Project, budget: Budget, frames: number, seed: number, flags: FlagValues, io: { cwd: string }): Promise<RunOutput> {
  const world = await createWorld(project, seed, flags['save-dir'] ? { saves: fileSaveStore(resolve(io.cwd, flags['save-dir'] as string)) } : {});
  const scene = pickScene(world, (flags.scene as string | undefined) ?? project.config.startScene);
  const changes = flags.inputs ? readInputs(resolve(io.cwd, flags.inputs as string), io.cwd) : [];

  const fail = (err: unknown): never => {
    const e = err as Error;
    throw new CliError('world-error', e.message, { detail: { frame: world.frame }, ...withSource(e, io.cwd), hint: 'fix the file in source and run again; the state up to the failing tick is in `frame`' });
  };
  await world.start(scene).catch(fail);
  try {
    world.input.schedule(changes);
  } catch (err) {
    throw new CliError('inputs-invalid', (err as Error).message, { expected: 'actions declared in defineInput', hint: `known actions: ${Object.keys(world.inputMap?.actions ?? {}).join(', ') || 'none (no input map)'}` });
  }

  const runId = `r_${randomUUID().slice(0, 8)}`;
  const rec = flags.artifacts ? createRecorder(world) : null;
  const save = (status: 'passed' | 'error', error?: { message: string; frame: number; source?: string }) =>
    rec ? writeRun(io.cwd, { runId, kind: 'run', project: project.config.name ?? '', scene, seed, frames: world.frame, hash: world.hash(), status, ...(error && { error }), ...(flags['save-dir'] ? { saveDir: String(flags['save-dir']) } : {}) }, { recorder: rec, world, inputs: changes }) : null;
  const events: Record<string, number> = {};
  const tickMs: number[] = [];
  try {
    for (let i = 0; i < frames; i++) {
      const from = world.frame;
      const t0 = performance.now();
      try {
        world.step(1);
      } catch (err) {
        rec?.stop();
        const e = err as Error;
        save('error', { message: e.message, frame: world.frame, ...withSource(e, io.cwd) });
        fail(err);
      }
      tickMs.push(performance.now() - t0);
      for (const e of world.observe({ entityIds: [], sinceFrame: from }).events) events[e.name] = (events[e.name] ?? 0) + 1;
      rec?.afterStep();
      try {
        budget.check(world.frame);
      } catch (err) {
        rec?.stop();
        const e = err as CliError;
        const artifacts = save('error', { message: e.message, frame: world.frame });
        throw new CliError(e.code, e.message, { ...e.fields, detail: { ...(e.fields.detail as object), runId, artifacts } });
      }
    }
  } finally {
    rec?.stop();
  }
  const artifacts = save('passed');

  const obs = world.observe(flags.entities ? { entityIds: list(flags.entities) } : {});
  const only = flags.components ? new Set(list(flags.components)) : null;
  const entities = only
    ? Object.fromEntries(Object.entries(obs.entities).map(([id, comps]) => [id, Object.fromEntries(Object.entries(comps).filter(([c]) => only.has(c)))]))
    : obs.entities;

  return { runId, scene, seed, frames, simTimeMs: obs.simTimeMs, hash: world.hash(), events, entities, metrics: { tickMs: percentiles(tickMs) }, artifacts };
}

export function pickScene(world: World, scene: string | undefined): string {
  const ids = world.sceneIds;
  if (scene === undefined) {
    if (ids.length === 1) return ids[0]!;
    throw new CliError('scene-not-found', ids.length ? 'several scenes: pass --scene' : 'the world has no scenes', { expected: 'one of the registered scene ids', detail: { scenes: ids }, hint: ids.length ? `--scene ${ids[0]}, or startScene in vibe.config.ts` : 'add a src/<id>.scene.ts with export default defineScene({...})' });
  }
  if (!ids.includes(scene)) throw new CliError('scene-not-found', `scene '${scene}' does not exist`, { expected: 'one of the registered scene ids', detail: { scenes: ids } });
  return scene;
}

export function readInputs(file: string, cwd: string): InputChange[] {
  let data: unknown;
  try {
    data = JSON.parse(readFileSync(file, 'utf8'));
  } catch (err) {
    throw new CliError('inputs-invalid', `cannot read inputs '${relative(cwd, file)}': ${(err as Error).message}`, { expected: 'a JSON array of { frame, action, value, player? }' });
  }
  if (!Array.isArray(data)) throw new CliError('inputs-invalid', 'inputs must be a JSON array', { expected: '[{ frame, action, value, player? }]' });
  return data.map((c, i) => {
    const ok = c && typeof c === 'object' && Number.isInteger(c.frame) && c.frame >= 0 && typeof c.action === 'string' && 'value' in c && (c.player === undefined || typeof c.player === 'string');
    if (!ok) throw new CliError('inputs-invalid', `inputs[${i}] is not a valid change`, { expected: '{ frame: integer >= 0, action: string, value, player?: string }', detail: { index: i, got: c } });
    return { frame: c.frame, action: c.action, value: c.value, player: c.player ?? LOCAL_PLAYER };
  });
}

const list = (v: unknown) => String(v).split(',').map((s) => s.trim()).filter(Boolean);

function percentiles(ms: number[]) {
  if (ms.length === 0) return { p50: 0, p95: 0, max: 0 };
  const s = [...ms].sort((a, b) => a - b);
  const at = (p: number) => Math.round(s[Math.min(s.length - 1, Math.floor(p * s.length))]! * 1000) / 1000;
  return { p50: at(0.5), p95: at(0.95), max: at(1) };
}
