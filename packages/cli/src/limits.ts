/**
 * Limites por sessão (#43): tempo de parede (`--timeout`) e de CPU (`--max-cpu`), em
 * segundos, para `vibe run`, `vibe test` e `vibe session start`. Vêm da flag, senão de
 * `vibe.config.ts > agent.limits`, senão (só no modo agente) de `AGENT_DEFAULT_LIMITS`.
 * 0 desliga.
 *
 * `check()` roda entre ticks e falha com `limit-exceeded` (o comando grava o que tiver
 * de evidência). Um tick que nunca termina não deixa `check()` rodar: o vigia, numa
 * worker thread, mata o processo (SIGKILL) `GRACE_S` depois do limite e registra o
 * motivo em `.vibe/policy.ndjson` e no stderr.
 */
import { Worker } from 'node:worker_threads';
import { join } from 'node:path';
import type { VibeConfig } from '@vibe-engine/core';
import { CliError, type FlagSpec, type FlagValues } from './registry.ts';
import { logPolicy, policyLogFile } from './policy.ts';

export interface Limits {
  /** Segundos de parede; 0 = sem limite. */
  timeout: number;
  /** Segundos de CPU do processo; 0 = sem limite. */
  cpu: number;
}

export type LimitKind = 'run' | 'test' | 'session';

/** Padrões do modo agente. `vibe test` roda em subprocessos, então só tem tempo de parede. */
export const AGENT_DEFAULT_LIMITS: Record<LimitKind, Limits> = {
  run: { timeout: 300, cpu: 300 },
  test: { timeout: 600, cpu: 0 },
  session: { timeout: 3600, cpu: 600 },
};

const GRACE_S = 2;

export const LIMIT_ERRORS = { 'limit-exceeded': 'the wall time (--timeout) or CPU time (--max-cpu) limit ran out; detail says which, partial evidence is in the run; logged in .vibe/policy.ndjson' };

export function limitFlags(kind: LimitKind): Record<string, FlagSpec> {
  const d = AGENT_DEFAULT_LIMITS[kind];
  const what = kind === 'session' ? 'the session' : `the ${kind}`;
  return {
    timeout: { type: 'number', doc: `seconds of wall time for ${what}; 0 = none (default: agent.limits.timeout, or ${d.timeout} in agent mode)` },
    ...(kind !== 'test' && { 'max-cpu': { type: 'number', doc: `seconds of CPU for ${what}; 0 = none (default: agent.limits.cpu, or ${d.cpu} in agent mode)` } as FlagSpec }),
  };
}

export function resolveLimits(kind: LimitKind, flags: FlagValues, config: VibeConfig, agent: boolean): Limits {
  const base = agent ? AGENT_DEFAULT_LIMITS[kind] : { timeout: 0, cpu: 0 };
  const pick = (flag: unknown, conf: number | undefined, def: number) => {
    const v = flag ?? conf ?? def;
    if (typeof v !== 'number' || !(v >= 0)) throw new CliError('usage', `limits must be seconds >= 0, got ${v}`, { expected: 'a number >= 0 (0 = no limit)' });
    return v;
  };
  return {
    timeout: pick(flags.timeout, config.agent?.limits?.timeout, base.timeout),
    cpu: kind === 'test' ? 0 : pick(flags['max-cpu'], config.agent?.limits?.cpu, base.cpu),
  };
}

export interface Budget {
  /** Falha com `limit-exceeded` (e registra) se algum limite acabou. */
  check(frame?: number): void;
  stop(): void;
}

export function startBudget(limits: Limits, root: string, command: string): Budget {
  if (!limits.timeout && !limits.cpu) return { check() {}, stop() {} };
  const t0 = performance.now();
  const cpu0 = process.cpuUsage();
  const watchdog = new Worker(WATCHDOG, { eval: true, workerData: { ...limits, grace: GRACE_S, cpu0, command, dir: join(root, '.vibe'), log: policyLogFile(root) } });
  watchdog.unref();
  return {
    check(frame) {
      const wall = (performance.now() - t0) / 1000;
      const u = process.cpuUsage(cpu0);
      const cpu = (u.user + u.system) / 1e6;
      const over = limits.timeout && wall > limits.timeout ? { limit: 'timeout', seconds: limits.timeout, used: wall } : limits.cpu && cpu > limits.cpu ? { limit: 'cpu', seconds: limits.cpu, used: cpu } : null;
      if (!over) return;
      const used = Math.round(over.used * 100) / 100;
      const reason = `${over.limit === 'timeout' ? 'wall time' : 'CPU time'} limit of ${over.seconds} s exceeded (${used} s)${frame !== undefined ? ` at tick ${frame}` : ''}`;
      logPolicy(root, { kind: 'limit-exceeded', command, reason, limit: over.limit, seconds: over.seconds, used, ...(frame !== undefined && { frame }) });
      throw new CliError('limit-exceeded', reason, { detail: { limit: over.limit, seconds: over.seconds, used, ...(frame !== undefined && { frame }) }, hint: `raise it with --${over.limit === 'timeout' ? 'timeout' : 'max-cpu'} or vibe.config.ts > agent.limits, or run fewer ticks` });
    },
    stop() {
      void watchdog.terminate();
    },
  };
}

// Worker em CommonJS (eval): lê a CPU do processo inteiro, que segue contando com a thread principal travada.
const WATCHDOG = `
const { workerData: w } = require('node:worker_threads');
const fs = require('node:fs');
const t0 = Date.now();
setInterval(() => {
  const wall = (Date.now() - t0) / 1000;
  const u = process.cpuUsage(w.cpu0);
  const cpu = (u.user + u.system) / 1e6;
  const over = w.timeout && wall > w.timeout + w.grace ? ['timeout', w.timeout] : w.cpu && cpu > w.cpu + w.grace ? ['cpu', w.cpu] : null;
  if (!over) return;
  const reason = 'vibe ' + w.command + ': ' + (over[0] === 'timeout' ? 'wall time' : 'CPU time') + ' limit of ' + over[1] + ' s exceeded and the process stopped answering (a tick that never ends?); killed';
  try {
    fs.mkdirSync(w.dir, { recursive: true });
    fs.appendFileSync(w.log, JSON.stringify({ at: new Date().toISOString(), kind: 'limit-exceeded', command: w.command, reason, limit: over[0], seconds: over[1], killed: true }) + '\\n');
  } catch {}
  fs.writeSync(2, 'error limit-exceeded: ' + reason + '\\n');
  process.kill(process.pid, 'SIGKILL');
}, 250);
`;
