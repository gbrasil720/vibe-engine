/**
 * Processo de uma sessão (`vibe session start` o cria, separado do terminal).
 * Protocolo RFC-003: POST /rpc com `{ protocolVersion: 1, requestId, method, payload }`
 * e `Authorization: Bearer <token>`, só em 127.0.0.1. O token e a porta ficam em
 * `.vibe/sessions/<id>.json` (modo 600). Sem chamadas por `idleMinutes`, sai sozinho.
 */
import { createServer } from 'node:http';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { CliError } from './registry.ts';
import { PROTOCOL_VERSION, createSessionHost, sessionsDir, type SessionFile, type SessionHost, type SessionOptions } from './session-host.ts';
import { startBudget, type Limits } from './limits.ts';

const MAX_BODY = 1 << 20;

const opts = JSON.parse(process.argv[2]!) as SessionOptions & { idleMinutes: number; limits: Limits };
const ipc = (m: object) => process.send?.(m);

// Limites da sessão (#43): o step que estoura responde `limit-exceeded`; parada ou rodando em
// tempo real, a checagem a cada segundo pega. Nos dois casos a sessão grava o run e fecha.
const budget = startBudget(opts.limits, opts.root, 'session');
let host: SessionHost;
try {
  host = await createSessionHost({ ...opts, check: (frame) => budget.check(frame) });
} catch (err) {
  const e = err instanceof CliError ? err : new CliError('internal', (err as Error).message);
  ipc({ error: e.toJSON().error });
  process.exit(1);
}

const token = randomBytes(24).toString('hex');
const file = join(sessionsDir(opts.root), `${opts.id}.json`);
let idle: ReturnType<typeof setTimeout>;
const touch = () => {
  clearTimeout(idle);
  idle = setTimeout(() => shutdown(), opts.idleMinutes * 60_000);
};
const shutdown = () => {
  budget.stop();
  host.close();
  rmSync(file, { force: true });
  rmSync(file.replace(/\.json$/, '.log'), { force: true }); // fechou limpo: o log só fica quando o processo morre
  server.close();
  process.exit(0);
};

const authorized = (header: string | undefined) => {
  const want = Buffer.from(`Bearer ${token}`);
  const got = Buffer.from(header ?? '');
  return got.length === want.length && timingSafeEqual(got, want);
};

const server = createServer((req, res) => {
  const reply = (status: number, body: object) => {
    res.writeHead(status, { 'content-type': 'application/json' });
    res.end(JSON.stringify(body));
  };
  // Host diferente de 127.0.0.1:porta = página de outro site tentando falar com a sessão (DNS rebinding).
  if (req.method !== 'POST' || req.url !== '/rpc' || req.headers.host !== `127.0.0.1:${port}`) return reply(404, { ok: false });
  if (!authorized(req.headers.authorization)) return reply(401, { ok: false, error: { code: 'session-unauthorized', message: 'missing or wrong session token' } });
  let size = 0;
  const chunks: Buffer[] = [];
  req.on('data', (c: Buffer) => {
    size += c.length;
    if (size > MAX_BODY) req.destroy();
    else chunks.push(c);
  });
  req.on('end', async () => {
    touch();
    let msg: { protocolVersion?: unknown; requestId?: unknown; method?: unknown; payload?: unknown };
    try {
      msg = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    } catch {
      return reply(400, { ok: false, error: { code: 'usage', message: 'body is not JSON' } });
    }
    const requestId = typeof msg.requestId === 'string' ? msg.requestId : null;
    if (msg.protocolVersion !== PROTOCOL_VERSION) return reply(400, { requestId, ok: false, error: { code: 'protocol-mismatch', message: `session speaks protocol ${PROTOCOL_VERSION}, got ${msg.protocolVersion}`, hint: 'the CLI and the session come from different engine versions: stop the session and start it again' } });
    if (typeof msg.method !== 'string' || (msg.payload !== undefined && (typeof msg.payload !== 'object' || msg.payload === null))) return reply(400, { requestId, ok: false, error: { code: 'usage', message: 'expected { method: string, payload?: object }' } });
    if (msg.method === 'stop') {
      reply(200, { requestId, ok: true, result: { session: opts.id, stopped: true } });
      return setImmediate(shutdown);
    }
    try {
      reply(200, { requestId, ok: true, result: await host.call(msg.method, (msg.payload ?? {}) as Record<string, unknown>) });
    } catch (err) {
      const e = err instanceof CliError ? err : new CliError('internal', (err as Error).message);
      if (e.code === 'limit-exceeded') return closeOnLimit(e, (fields) => reply(200, { requestId, ok: false, error: { ...e.toJSON().error, ...fields } }));
      reply(200, { requestId, ok: false, error: e.toJSON().error });
    }
  });
});

/** Grava o que aconteceu como run (evidência parcial) e fecha a sessão. */
async function closeOnLimit(e: CliError, answer?: (fields: { detail: object }) => void) {
  clearInterval(watch);
  const saved = (await host.call('save', { error: e.message }).catch(() => ({}))) as { runId?: string; artifacts?: string };
  answer?.({ detail: { ...(e.fields.detail as object), runId: saved.runId, artifacts: saved.artifacts, closed: true } });
  setImmediate(shutdown);
}

const watch = setInterval(() => {
  try {
    budget.check();
  } catch (err) {
    void closeOnLimit(err as CliError);
  }
}, 1000);

let port = 0;
server.listen(0, '127.0.0.1', () => {
  port = (server.address() as { port: number }).port;
  const status = host.call('status', {}) as Promise<{ scene: string; seed: number }>;
  void status.then((s) => {
    const info: SessionFile = { id: opts.id, pid: process.pid, port, token, scene: s.scene, seed: s.seed, startedAt: new Date().toISOString() };
    mkdirSync(sessionsDir(opts.root), { recursive: true });
    writeFileSync(file, JSON.stringify(info, null, 2), { mode: 0o600 });
    touch();
    ipc({ ready: info });
  });
});

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
