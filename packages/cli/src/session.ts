/**
 * `vibe session ...` (ADR-0009, RFC-003): comandos curtos que falam com uma
 * sessão viva. `start` sobe o processo da sessão; o resto acha a sessão em
 * `.vibe/sessions/` (a única aberta, ou `--session <id>`) e chama um método.
 */
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, openSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { extname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';
import { CliError, defineCommand, type Capability, type CommandSpec, type FlagSpec, type FlagValues, type PositionalSpec } from './registry.ts';
import { CONFIG_FILE, PROJECT_ERRORS, loadConfig } from './project.ts';
import { LIMIT_ERRORS, limitFlags, resolveLimits } from './limits.ts';
import { PROTOCOL_VERSION, sessionsDir, type SessionFile } from './session-host.ts';

const SESSION_ERRORS: Record<string, string> = {
  'session-not-found': 'no open session with that id (or several are open and --session is missing)',
  'session-unreachable': 'the session process is gone or does not answer',
  'session-unauthorized': 'the session token in .vibe/sessions/ does not match',
  'protocol-mismatch': 'the CLI and the session process come from different engine versions',
};

const sessionFlag: Record<string, FlagSpec> = { session: { type: 'string', doc: 'session id (default: the only open session in this project)' } };
const revisionFlag: Record<string, FlagSpec> = { revision: { type: 'number', doc: 'fail with session-revision-stale if the session changed since this revision' } };
const HEAD = { session: 'session id', frame: 'current tick', revision: 'state revision: goes up on every change' };
const STATUS = { ...HEAD, scene: 'active scene', seed: 'session seed', running: 'true while resumed (real time)', simTimeMs: 'simulated time in ms', tickRate: 'ticks per second', hash: 'state hash (same seed + same inputs = same hash)', entities: 'entity count', error: 'last world error ({ frame, message, source }) or null' };

/** Sessões abertas no projeto; arquivos de processos mortos são apagados. */
export function listSessions(root: string): SessionFile[] {
  const dir = sessionsDir(root);
  if (!existsSync(dir)) return [];
  const out: SessionFile[] = [];
  for (const name of readdirSync(dir).filter((n) => n.endsWith('.json'))) {
    const path = join(dir, name);
    try {
      const s = JSON.parse(readFileSync(path, 'utf8')) as SessionFile;
      process.kill(s.pid, 0);
      out.push(s);
    } catch {
      rmSync(path, { force: true });
    }
  }
  return out.sort((a, b) => a.startedAt.localeCompare(b.startedAt));
}

function findSession(root: string, id: string | undefined): SessionFile {
  const open = listSessions(root);
  const ids = open.map((s) => s.id);
  if (id !== undefined) {
    const s = open.find((x) => x.id === id);
    if (!s) throw new CliError('session-not-found', `session '${id}' is not open`, { detail: { open: ids }, hint: ids.length ? `open: ${ids.join(', ')}` : 'vibe session start' });
    return s;
  }
  if (open.length === 1) return open[0]!;
  throw new CliError('session-not-found', open.length ? `${open.length} sessions are open: pass --session` : 'no session is open in this project', { detail: { open: ids }, hint: open.length ? `--session ${ids[0]}` : 'vibe session start [--scene <id>] [--seed <n>] (a session closed by a limit is in .vibe/policy.ndjson)' });
}

export async function callSession(s: SessionFile, method: string, payload: Record<string, unknown> = {}): Promise<Record<string, unknown>> {
  let res: Response;
  try {
    res = await fetch(`http://127.0.0.1:${s.port}/rpc`, {
      method: 'POST',
      headers: { authorization: `Bearer ${s.token}`, 'content-type': 'application/json' },
      body: JSON.stringify({ protocolVersion: PROTOCOL_VERSION, requestId: randomUUID(), method, payload }),
      signal: AbortSignal.timeout(60_000),
    });
  } catch (err) {
    throw new CliError('session-unreachable', `session '${s.id}' does not answer: ${(err as Error).message}`, { hint: 'vibe session list (removes dead sessions), then vibe session start' });
  }
  const body = (await res.json().catch(() => ({}))) as { ok?: boolean; result?: Record<string, unknown>; error?: { code: string; message: string; [k: string]: unknown } };
  if (body.ok) return body.result!;
  const { code = 'internal', message = `session answered HTTP ${res.status}`, ...fields } = body.error ?? {};
  throw new CliError(code, message, fields);
}

const toPayload = (flags: FlagValues, names: string[]) => Object.fromEntries(names.filter((n) => flags[n] !== undefined).map((n) => [n, flags[n]]));

interface SessionCommandSpec {
  verb: string;
  summary: string;
  /** Padrão `run`: mexe na sessão. Leitura pura declara `read`. */
  capability?: Capability;
  positionals?: PositionalSpec[];
  flags?: Record<string, FlagSpec>;
  mutating?: boolean;
  output: Record<string, string>;
  errors?: Record<string, string>;
  payload?(flags: FlagValues, positionals: string[], cwd: string): Record<string, unknown>;
  human?(out: Record<string, unknown>): string;
}

const head = (o: Record<string, unknown>) => `${o.session} · tick ${o.frame} · revision ${o.revision}`;
const statusLine = (o: Record<string, unknown>) => `${head(o)} · ${o.scene} · seed ${o.seed} · ${o.running ? 'running' : 'paused'} · hash ${o.hash} · ${o.entities} entities${o.error ? `\nlast error at tick ${(o.error as { frame: number }).frame}: ${(o.error as { message: string }).message}` : ''}`;

function sessionCommand(c: SessionCommandSpec): CommandSpec<Record<string, unknown>> {
  return defineCommand({
    name: `session ${c.verb}`,
    summary: c.summary,
    capability: c.capability ?? 'run',
    ...(c.positionals && { positionals: c.positionals }),
    flags: { ...sessionFlag, ...(c.mutating ? revisionFlag : {}), ...c.flags },
    output: c.output,
    errors: { ...SESSION_ERRORS, ...c.errors },
    async run({ flags, positionals, io }) {
      const s = findSession(io.cwd, flags.session as string | undefined);
      const payload = { ...(c.payload?.(flags, positionals, io.cwd) ?? {}), ...(flags.revision !== undefined && { revision: flags.revision }) };
      return callSession(s, c.verb, payload);
    },
    human: c.human ?? statusLine,
  });
}

const start = defineCommand<Record<string, unknown>>({
  name: 'session start',
  capability: 'run',
  summary: 'Open a live session: the scene loads paused at tick 0 in a background process; other session commands drive it',
  flags: {
    scene: { type: 'string', doc: 'scene id; default: startScene in vibe.config.ts, or the only scene' },
    seed: { type: 'number', default: 1, doc: 'session seed' },
    'save-dir': { type: 'string', writes: true, doc: 'read and write saves as files in this folder (default: in memory)' },
    idle: { type: 'number', default: 30, doc: 'minutes without commands before the session closes itself' },
    ...limitFlags('session'),
  },
  output: { ...STATUS, log: 'file with the session process output (console.log of the game)' },
  errors: { ...PROJECT_ERRORS, ...SESSION_ERRORS, 'scene-not-found': 'the scene id is not registered', 'world-error': 'the scene setup threw; source points at the game file' },
  async run({ flags, io }) {
    const limits = resolveLimits('session', flags, await loadConfig(io.cwd), io.agent);
    if (!existsSync(join(io.cwd, CONFIG_FILE))) throw new CliError('config-missing', `no ${CONFIG_FILE} in ${io.cwd}`, { hint: 'run vibe session start in the project folder' });
    const seed = flags.seed as number;
    const idle = flags.idle as number;
    if (!Number.isInteger(seed)) throw new CliError('usage', `--seed must be an integer, got ${seed}`, { expected: 'integer' });
    if (!(idle > 0)) throw new CliError('usage', `--idle must be a positive number of minutes, got ${idle}`);
    const id = `s_${randomUUID().slice(0, 6)}`;
    const dir = sessionsDir(io.cwd);
    mkdirSync(dir, { recursive: true });
    const logFile = join(dir, `${id}.log`);
    const log = openSync(logFile, 'w');
    const here = fileURLToPath(import.meta.url);
    const daemon = resolve(here, '..', `session-daemon${extname(here)}`);
    const opts = { id, root: io.cwd, seed, idleMinutes: idle, limits, ...(flags.scene !== undefined && { scene: flags.scene }), ...(flags['save-dir'] !== undefined && { saveDir: flags['save-dir'] }) };
    const child = spawn(process.execPath, [daemon, JSON.stringify(opts)], { cwd: io.cwd, detached: true, stdio: ['ignore', log, log, 'ipc'] });
    const msg = await new Promise<{ ready?: SessionFile; error?: { code: string; message: string } }>((ok) => {
      const timer = setTimeout(() => ok({ error: { code: 'session-unreachable', message: 'the session did not start in 60 s' } }), 60_000);
      child.once('message', (m) => { clearTimeout(timer); ok(m as never); });
      child.once('exit', (code) => { clearTimeout(timer); ok({ error: { code: 'session-unreachable', message: `the session process exited (code ${code}); see ${relative(io.cwd, logFile)}` } }); });
    });
    child.removeAllListeners();
    if (child.connected) child.disconnect();
    child.unref();
    if (msg.error) {
      if (child.exitCode === null) child.kill();
      const { code, message, ...fields } = msg.error;
      throw new CliError(code, message, fields);
    }
    return { ...(await callSession(msg.ready!, 'status')), log: relative(io.cwd, logFile) };
  },
  human: (o) => `${statusLine(o)}\nnext: vibe session step 60 · vibe session inspect <entity> · vibe session stop`,
});

const listCmd = defineCommand<{ sessions: Array<Omit<SessionFile, 'token' | 'port'>> }>({
  name: 'session list',
  capability: 'read',
  summary: 'List the open sessions of this project (and forget dead ones)',
  flags: {},
  output: { sessions: 'open sessions: id, pid, scene, seed, startedAt' },
  errors: {},
  async run({ io }) {
    return { sessions: listSessions(io.cwd).map(({ token: _t, port: _p, ...s }) => s) };
  },
  human: ({ sessions }) => (sessions.length ? sessions.map((s) => `${s.id}  ${s.scene}  seed ${s.seed}  pid ${s.pid}  since ${s.startedAt}`).join('\n') : 'no open sessions (vibe session start)'),
});

const parseValue = (raw: string) => {
  try {
    return JSON.parse(raw);
  } catch {
    throw new CliError('usage', `value '${raw}' is not JSON`, { expected: 'true | false | a number | [x,y]' });
  }
};

const readChanges = (file: string, cwd: string) => {
  try {
    return JSON.parse(readFileSync(resolve(cwd, file), 'utf8'));
  } catch (err) {
    throw new CliError('input-invalid', `cannot read '${file}': ${(err as Error).message}`, { expected: 'a JSON array of { frame, action, value, player? }' });
  }
};

export const SESSION_COMMANDS: CommandSpec<any>[] = [
  start,
  listCmd,
  sessionCommand({ verb: 'status', capability: 'read', summary: 'Show tick, revision, scene, seed, running/paused, state hash and the last world error', output: STATUS }),
  sessionCommand({
    verb: 'step',
    summary: 'Advance a paused session by exactly N fixed ticks and count the events emitted',
    positionals: [{ name: 'frames', doc: 'ticks to advance (default 1)' }],
    mutating: true,
    output: { ...STATUS, stepped: 'ticks advanced', events: 'count of each event name emitted in these ticks' },
    errors: { 'session-running': 'the session is resumed; pause it first', 'session-revision-stale': 'the session changed since --revision', 'world-error': 'a system threw; source points at the game file', ...LIMIT_ERRORS },
    payload: (_f, [frames]) => ({ frames: frames === undefined ? 1 : Number(frames) }),
    human: (o) => `${statusLine(o)}\nevents: ${Object.entries(o.events as Record<string, number>).map(([n, c]) => `${n} ${c}`).join(', ') || 'none'}`,
  }),
  sessionCommand({ verb: 'pause', summary: 'Stop real-time ticking (sessions start paused)', output: STATUS }),
  sessionCommand({ verb: 'resume', summary: 'Tick in real time (tickRate per second) until pause; an error pauses it', mutating: true, output: STATUS, errors: { 'session-revision-stale': 'the session changed since --revision' } }),
  sessionCommand({
    verb: 'reset',
    summary: 'Start the scene again at tick 0 (same seed and scene unless given)',
    flags: { seed: { type: 'number', doc: 'new seed' }, scene: { type: 'string', doc: 'another scene' } },
    mutating: true,
    output: STATUS,
    errors: { 'scene-not-found': 'the scene id is not registered', 'session-revision-stale': 'the session changed since --revision', 'world-error': 'the scene setup threw' },
    payload: (f) => toPayload(f, ['seed', 'scene']),
  }),
  sessionCommand({
    verb: 'input',
    summary: 'Schedule input by tick: a value now (or --at), --press for one tick, --frames to hold then release, or --file with a recorded sequence',
    positionals: [{ name: 'action', doc: 'action from defineInput (not with --file)' }, { name: 'value', doc: 'JSON value: true, 0.5, [1,0] (not with --press)' }],
    flags: {
      press: { type: 'boolean', default: false, doc: 'press a button for exactly one tick' },
      frames: { type: 'number', doc: 'hold the value for N ticks, then release (false / 0 / [0,0])' },
      at: { type: 'number', doc: 'tick to apply at (default: the next tick)' },
      player: { type: 'string', doc: "player id (default 'local')" },
      file: { type: 'string', doc: 'JSON file with [{ frame, action, value, player? }] (world.input.recorded() format)' },
    },
    mutating: true,
    output: { ...HEAD, scheduled: 'changes scheduled: { frame, player, action, value }' },
    errors: { 'input-invalid': 'unknown action, value of the wrong type, tick in the past or bad file', 'session-revision-stale': 'the session changed since --revision' },
    payload(f, [action, value], cwd) {
      if (f.file !== undefined) return { changes: readChanges(f.file as string, cwd) };
      if (action === undefined) throw new CliError('usage', 'input needs an action (or --file)', { hint: 'vibe session input jump --press' });
      return { action, ...(value !== undefined && { value: parseValue(value) }), ...(f.press ? { press: true } : {}), ...toPayload(f, ['frames', 'at', 'player']) };
    },
    human: (o) => `${head(o)}\n${(o.scheduled as Array<{ frame: number; action: string; value: unknown; player: string }>).map((c) => `tick ${c.frame}: ${c.player} ${c.action} = ${JSON.stringify(c.value)}`).join('\n')}`,
  }),
  sessionCommand({
    verb: 'query',
    capability: 'read',
    summary: 'List entity ids (spawn order) that have every given component, a page at a time',
    flags: { with: { type: 'string', doc: 'comma-separated component ids (default: every entity)' }, limit: { type: 'number', default: 50, doc: 'page size' }, cursor: { type: 'string', doc: 'the next value of the previous page' } },
    output: { ...HEAD, total: 'matching entities', entities: 'this page: { id, components }', next: 'cursor for the next page, or null' },
    payload: (f) => toPayload(f, ['with', 'limit', 'cursor']),
    human: (o) => `${head(o)} · ${o.total} entities\n${(o.entities as Array<{ id: string; components: string[] }>).map((e) => `${e.id}  ${e.components.join(', ')}`).join('\n')}${o.next ? `\nmore: --cursor ${o.next}` : ''}`,
  }),
  sessionCommand({
    verb: 'inspect',
    capability: 'read',
    summary: 'Show the component values of one entity',
    positionals: [{ name: 'entity', doc: 'entity id', required: true }],
    flags: { components: { type: 'string', doc: 'comma-separated component ids (default: all)' } },
    output: { ...HEAD, entity: 'entity id', hidden: 'hidden by its scene/state', components: 'component id → value' },
    errors: { 'entity-not-found': 'no entity with that id at this tick' },
    payload(f, [entity]) {
      if (entity === undefined) throw new CliError('usage', 'inspect needs an entity id', { hint: 'vibe session query lists ids' });
      return { entity, ...toPayload(f, ['components']) };
    },
    human: (o) => `${head(o)} · ${o.entity}${o.hidden ? ' (hidden)' : ''}\n${Object.entries(o.components as Record<string, unknown>).map(([c, v]) => `${c} ${JSON.stringify(v)}`).join('\n')}`,
  }),
  sessionCommand({
    verb: 'events',
    capability: 'read',
    summary: 'Events emitted since a tick (physics contacts, input, game events), newest last',
    flags: { since: { type: 'number', doc: 'from this tick (default 0)' }, filter: { type: 'string', doc: "comma-separated names; a trailing * matches a prefix ('physics.*')" }, limit: { type: 'number', default: 100, doc: 'at most this many (the newest)' } },
    output: { ...HEAD, total: 'matching events in the session log', oldest: 'oldest tick still in the log (it keeps the last 5000 events)', events: '{ frame, name, payload }' },
    payload: (f) => toPayload(f, ['since', 'filter', 'limit']),
    human: (o) => `${head(o)} · ${o.total} events\n${(o.events as Array<{ frame: number; name: string; payload: unknown }>).map((e) => `@${e.frame} ${e.name} ${JSON.stringify(e.payload)}`).join('\n')}`,
  }),
  sessionCommand({
    verb: 'state',
    capability: 'read',
    summary: 'Scene, active states, resources and the last recorded input changes',
    flags: { inputs: { type: 'number', default: 20, doc: 'how many recorded input changes' } },
    output: { ...HEAD, scene: 'active scene', states: 'active states', resources: 'resource id → inspect()', inputs: 'last recorded input changes (replayable with vibe run --inputs)' },
    payload: (f) => toPayload(f, ['inputs']),
    human: (o) => `${head(o)} · ${o.scene} · states ${(o.states as string[]).join(', ') || 'none'}\nresources ${JSON.stringify(o.resources)}\ninputs ${JSON.stringify(o.inputs)}`,
  }),
  sessionCommand({
    verb: 'save',
    summary: 'Write what happened since the last start/reset as a run (.vibe/runs/<runId>/: inputs, events, logs, trace), replayable with vibe replay',
    output: { ...HEAD, runId: 'run id (vibe replay <runId>)', artifacts: 'run folder' },
    human: (o) => `${head(o)}\nsaved ${o.runId} → ${o.artifacts} (vibe replay ${o.runId})`,
  }),
  sessionCommand({ verb: 'stop', summary: 'Close the session and its process', output: { session: 'session id', stopped: 'true' }, human: (o) => `${o.session} stopped` }),
];
