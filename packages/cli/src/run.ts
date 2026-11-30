/**
 * `vibe run --headless`: roda uma cena no Node, sem renderer, e devolve estado,
 * contagem de eventos, hash e tempo por tick.
 */
import { existsSync, readFileSync } from 'node:fs';
import { relative, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { randomUUID } from 'node:crypto';
import { LOCAL_PLAYER, type InputChange, type World } from '@vibe-engine/core';
import { CliError, defineCommand } from './registry.ts';

export const DEFAULT_ENTRY = 'src/game.ts';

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
}

export const run = defineCommand<RunOutput>({
  name: 'run',
  summary: 'Run a scene for N ticks without a screen and print state, event counts and the state hash',
  flags: {
    headless: { type: 'boolean', default: true, doc: 'run without a renderer (the only mode today; the preview is `vibe dev`, #27)' },
    entry: { type: 'string', default: DEFAULT_ENTRY, doc: 'module exporting createWorld({ seed }) (provisional until suffix discovery, #57)' },
    scene: { type: 'string', doc: 'scene id; optional when the project has a single scene' },
    frames: { type: 'number', default: 600, doc: 'ticks to simulate' },
    seed: { type: 'number', default: 1, doc: 'session seed (same seed + same inputs = same hash)' },
    inputs: { type: 'string', doc: 'JSON file with [{ frame, action, value, player? }] (the format of world.input.recorded())' },
    entities: { type: 'string', doc: 'comma-separated entity ids to include in the output (default: all)' },
    components: { type: 'string', doc: 'comma-separated component ids to include in the output (default: all)' },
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
  },
  errors: {
    'entry-not-found': 'the entry file does not exist',
    'entry-invalid': 'the entry failed to load or does not export createWorld({ seed })',
    'scene-not-found': 'the scene id is not registered (or --scene is missing with several scenes)',
    'inputs-invalid': 'the inputs file is missing, is not JSON or has an invalid change',
    'world-error': 'a system, listener or scene setup threw; source points at the game file',
  },

  async run({ flags, io }) {
    const frames = flags.frames as number;
    const seed = flags.seed as number;
    if (!Number.isInteger(frames) || frames < 0) throw new CliError('usage', `--frames must be a non-negative integer, got ${frames}`, { expected: 'integer >= 0' });
    if (!Number.isInteger(seed)) throw new CliError('usage', `--seed must be an integer, got ${seed}`, { expected: 'integer' });

    const world = await loadWorld(resolve(io.cwd, flags.entry as string), seed, io.cwd);
    const scene = pickScene(world, flags.scene as string | undefined);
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

    const events: Record<string, number> = {};
    const tickMs: number[] = [];
    for (let i = 0; i < frames; i++) {
      const from = world.frame;
      const t0 = performance.now();
      try {
        world.step(1);
      } catch (err) {
        fail(err);
      }
      tickMs.push(performance.now() - t0);
      for (const e of world.observe({ entityIds: [], sinceFrame: from }).events) events[e.name] = (events[e.name] ?? 0) + 1;
    }

    const obs = world.observe(flags.entities ? { entityIds: list(flags.entities) } : {});
    const only = flags.components ? new Set(list(flags.components)) : null;
    const entities = only
      ? Object.fromEntries(Object.entries(obs.entities).map(([id, comps]) => [id, Object.fromEntries(Object.entries(comps).filter(([c]) => only.has(c)))]))
      : obs.entities;

    return { runId: `r_${randomUUID().slice(0, 8)}`, scene, seed, frames, simTimeMs: obs.simTimeMs, hash: world.hash(), events, entities, metrics: { tickMs: percentiles(tickMs) } };
  },

  human(out) {
    const events = Object.entries(out.events).map(([n, c]) => `${n} ${c}`).join(', ') || 'none';
    return [
      `${out.scene} · ${out.frames} ticks (${(out.simTimeMs / 1000).toFixed(1)} s simulated) · seed ${out.seed} · hash ${out.hash}`,
      `events: ${events}`,
      `entities: ${Object.keys(out.entities).length}`,
      `tick ms: p50 ${out.metrics.tickMs.p50} · p95 ${out.metrics.tickMs.p95} · max ${out.metrics.tickMs.max}`,
    ].join('\n');
  },
});

async function loadWorld(file: string, seed: number, cwd: string): Promise<World> {
  if (!existsSync(file)) throw new CliError('entry-not-found', `entry '${relative(cwd, file)}' does not exist`, { expected: 'a module exporting createWorld({ seed })', hint: 'pass --entry <file>' });
  let mod: { createWorld?: unknown };
  try {
    mod = await import(pathToFileURL(file).href);
  } catch (err) {
    throw new CliError('entry-invalid', `entry '${relative(cwd, file)}' failed to load: ${(err as Error).message}`, withSource(err as Error, cwd));
  }
  if (typeof mod.createWorld !== 'function') {
    throw new CliError('entry-invalid', `entry '${relative(cwd, file)}' does not export createWorld`, { expected: 'export function createWorld({ seed }): World | Promise<World>', detail: { exports: Object.keys(mod) }, source: relative(cwd, file) });
  }
  let world: unknown;
  try {
    world = await mod.createWorld({ seed });
  } catch (err) {
    throw new CliError('entry-invalid', `createWorld() threw: ${(err as Error).message}`, withSource(err as Error, cwd));
  }
  if (!world || typeof (world as World).step !== 'function') throw new CliError('entry-invalid', 'createWorld() did not return a World', { expected: 'World | Promise<World>', source: relative(cwd, file) });
  return world as World;
}

function pickScene(world: World, scene: string | undefined): string {
  const ids = world.sceneIds;
  if (scene === undefined) {
    if (ids.length === 1) return ids[0]!;
    throw new CliError('scene-not-found', ids.length ? 'several scenes: pass --scene' : 'the world has no scenes', { expected: 'one of the registered scene ids', detail: { scenes: ids }, hint: ids.length ? `--scene ${ids[0]}` : 'register scenes in new World({ scenes })' });
  }
  if (!ids.includes(scene)) throw new CliError('scene-not-found', `scene '${scene}' does not exist`, { expected: 'one of the registered scene ids', detail: { scenes: ids } });
  return scene;
}

function readInputs(file: string, cwd: string): InputChange[] {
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

/**
 * `arquivo:linha` do jogo que causou o erro: o `(at ...)` da mensagem, ou o
 * primeiro frame da pilha (da causa mais interna) fora dos pacotes da engine.
 */
export function withSource(err: Error, cwd: string): { source?: string } {
  const at = /\(at ([^()]+:\d+)\)/.exec(err.message);
  if (at) return { source: at[1]! };
  let inner: Error = err;
  while (inner.cause instanceof Error) inner = inner.cause;
  for (const line of (inner.stack ?? '').split('\n').slice(1)) {
    const m = /(?:\(|at )((?:file:\/\/)?[^()\s]+?):(\d+):\d+\)?$/.exec(line.trim());
    if (!m || m[1]!.startsWith('node:') || /\/packages\/[^/]+\/src\//.test(m[1]!) || m[1]!.includes('/node_modules/')) continue;
    return { source: `${relative(cwd, m[1]!.replace(/^file:\/\//, ''))}:${m[2]}` };
  }
  return {};
}

const list = (v: unknown) => String(v).split(',').map((s) => s.trim()).filter(Boolean);

function percentiles(ms: number[]) {
  if (ms.length === 0) return { p50: 0, p95: 0, max: 0 };
  const s = [...ms].sort((a, b) => a - b);
  const at = (p: number) => Math.round(s[Math.min(s.length - 1, Math.floor(p * s.length))]! * 1000) / 1000;
  return { p50: at(0.5), p95: at(0.95), max: at(1) };
}
