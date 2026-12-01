/** `vibe replay <runId>` (#37) e `vibe runs` (#39). */
import { resolve } from 'node:path';
import { CliError, defineCommand } from './registry.ts';
import { PROJECT_ERRORS, createWorld, loadProject } from './project.ts';
import { withSource } from './source.ts';
import { fileSaveStore } from './save-store.ts';
import { SNAPSHOT_EVERY, createRecorder, diffEntities, listRuns, readRun, type FieldDiff, type RunMeta } from './artifacts.ts';

export interface ReplayOutput {
  runId: string;
  same: true;
  frames: number;
  hash: string;
  warnings: string[];
}

interface Divergence {
  runId: string;
  frames: number;
  /** Primeiro tick cujo hash difere do gravado. */
  firstDivergentFrame: number;
  /** Tick do estado completo comparado (o primeiro guardado a partir da divergência). */
  comparedAt: number;
  diff: FieldDiff[];
  firstEventDiff: { index: number; recorded: unknown; now: unknown } | null;
  warnings: string[];
}

export const replay = defineCommand<ReplayOutput>({
  name: 'replay',
  capability: 'run',
  summary: 'Run a recorded run again (same scene, seed and inputs) with the current code and show the first tick that differs, field by field',
  positionals: [{ name: 'runId', doc: 'run id from vibe run, vibe session save or vibe runs', required: true }],
  flags: {},
  output: { runId: 'run replayed', same: 'true: every tick has the recorded hash', frames: 'ticks replayed', hash: 'final hash', warnings: 'reasons a replay may differ without a code change (saves in files, dirty git...)' },
  errors: {
    ...PROJECT_ERRORS,
    'run-not-found': 'no run with that id in .vibe/runs',
    'run-not-replayable': 'the run has no scene/seed/trace (a vibe test run, or written with --no-artifacts)',
    'replay-diverged': 'the state differs from the recording; detail has the first tick, the field diff and the first different event',
    'world-error': 'a system threw during the replay; source points at the game file',
  },
  async run({ positionals, io }) {
    const id = positionals[0];
    if (!id) throw new CliError('usage', 'replay needs a run id', { hint: 'vibe runs lists them' });
    const run = readRun(io.cwd, id);
    const { meta, trace } = run;
    if (!trace || meta.scene === undefined || meta.seed === undefined || meta.frames === undefined) throw new CliError('run-not-replayable', `run '${id}' (${meta.kind}) has no scene, seed and trace to replay`, { hint: 'replay runs from vibe run or vibe session save' });
    const warnings = [
      ...(meta.saveDir ? [`saves come from files in ${meta.saveDir}; if they changed, the replay differs`] : []),
      ...(meta.status === 'error' ? [`the recorded run stopped with an error at tick ${meta.error?.frame}`] : []),
    ];

    const project = await loadProject(io.cwd);
    const world = await createWorld(project, meta.seed, meta.saveDir ? { saves: fileSaveStore(resolve(io.cwd, meta.saveDir)) } : {});
    const fail = (err: unknown): never => {
      const e = err as Error;
      throw new CliError('world-error', e.message, { detail: { frame: world.frame }, ...withSource(e, io.cwd), hint: 'the current code throws where the recording did not (or the recording also stopped here: see warnings)' });
    };
    await world.start(meta.scene).catch(fail);
    world.input.schedule(run.inputs);
    const rec = createRecorder(world);
    let first: number | null = trace.hashes[world.frame] !== undefined && trace.hashes[world.frame] !== rec.hashes[world.frame] ? world.frame : null;
    try {
      while (world.frame < meta.frames) {
        try {
          world.step(1);
        } catch (err) {
          if (meta.status === 'error' && world.frame >= (meta.error?.frame ?? Infinity)) break; // o gravado também parou aqui
          fail(err);
        }
        rec.afterStep();
        const f = world.frame;
        if (first === null && trace.hashes[f] !== undefined && trace.hashes[f] !== rec.hashes[f]) first = f;
        // Para no primeiro estado completo guardado depois da divergência: é ele que mostra o que mudou.
        if (first !== null && trace.snapshots[f]) break;
      }
    } finally {
      rec.stop();
    }

    if (first === null) return { runId: id, same: true, frames: world.frame, hash: world.hash(), warnings };

    const comparedAt = world.frame;
    const recorded = trace.snapshots[comparedAt] ?? {};
    const now = world.observe({}).entities;
    const upTo = (e: { frame: number }) => e.frame < comparedAt;
    const a = run.events.filter(upTo);
    const b = rec.events.filter(upTo);
    let firstEventDiff: Divergence['firstEventDiff'] = null;
    for (let i = 0; i < Math.max(a.length, b.length); i++) {
      if (JSON.stringify(a[i]) !== JSON.stringify(b[i])) { firstEventDiff = { index: i, recorded: a[i] ?? null, now: b[i] ?? null }; break; }
    }
    const detail: Divergence = { runId: id, frames: meta.frames, firstDivergentFrame: first, comparedAt, diff: trace.snapshots[comparedAt] ? diffEntities(recorded, now) : [], firstEventDiff, warnings };
    const top = detail.diff[0];
    throw new CliError('replay-diverged', `state differs from tick ${first}${top ? `: ${top.entity}${top.path ? ` ${top.path}` : ''} was ${JSON.stringify(top.recorded)}, now ${JSON.stringify(top.now)}` : ''}`, {
      detail,
      hint: comparedAt === first ? 'the diff is at the first different tick' : `the hash first differs at tick ${first}; the full state is compared at tick ${comparedAt} (snapshots every ${SNAPSHOT_EVERY} ticks)`,
    });
  },
  human: (o) => `same · ${o.frames} ticks · hash ${o.hash}${o.warnings.length ? `\nwarnings: ${o.warnings.join('; ')}` : ''}`,
});

type RunRow = Pick<RunMeta, 'runId' | 'kind' | 'createdAt' | 'status'> & { [K in 'scene' | 'seed' | 'frames' | 'hash']: RunMeta[K] | undefined };

export const runs = defineCommand<{ runs: RunRow[] }>({
  name: 'runs',
  capability: 'read',
  summary: 'List the recorded runs in .vibe/runs (newest first; the last 50 are kept)',
  flags: { limit: { type: 'number', default: 20, doc: 'how many' } },
  output: { runs: 'runId, kind (run | session | test), createdAt, status, scene, seed, frames, hash' },
  errors: {},
  async run({ flags, io }) {
    return { runs: listRuns(io.cwd).slice(0, flags.limit as number).map(({ runId, kind, createdAt, status, scene, seed, frames, hash }) => ({ runId, kind, createdAt, status, scene, seed, frames, hash })) };
  },
  human: ({ runs: list }) => (list.length ? list.map((r) => `${r.runId}  ${r.kind.padEnd(7)} ${r.status.padEnd(6)} ${r.createdAt}  ${r.scene ?? ''}${r.frames !== undefined ? ` · ${r.frames} ticks` : ''}`).join('\n') : 'no runs yet (vibe run, vibe session save, vibe test)'),
});
