import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { main } from '@vibe-engine/cli';
import { createSessionHost } from '../src/session-host.ts';
import { CliError } from '../src/registry.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const game = join(here, 'fixtures/game');

async function vibe(cwd: string, ...argv: string[]) {
  const out: string[] = [];
  const code = await main([...argv, '--json'], { cwd, stdout: (s) => out.push(s), stderr: () => {} });
  return { code, json: JSON.parse(out.join('\n')) };
}

const errorCode = (p: Promise<unknown>) => p.then(() => 'no error', (e: CliError) => e.code);

test('host: step(60) advances exactly 60 ticks; reset goes back to tick 0; same inputs give the run hash', async () => {
  const host = await createSessionHost({ id: 's_test', root: game, seed: 3 });
  const s = (await host.call('step', { frames: 60 })) as { frame: number; revision: number; events: Record<string, number> };
  assert.equal(s.frame, 60);
  assert.equal(s.events['test.ticked'], 12);
  const r = (await host.call('reset', {})) as { frame: number; seed: number };
  assert.equal(r.frame, 0);
  assert.equal(r.seed, 3);

  // A mesma sequência do `vibe run --inputs` dá o mesmo hash (replay determinístico).
  await host.call('step', { frames: 9 });
  await host.call('input', { action: 'bump', press: true });
  const end = (await host.call('step', { frames: 2 })) as { hash: string };
  const run = await vibe(game, 'run', '--seed', '3', '--frames', '11', '--inputs', join(here, 'fixtures/session-bump.json'));
  assert.equal(end.hash, run.json.hash);
  const counter = (await host.call('inspect', { entity: 'counter' })) as { components: { Counter: { value: number } } };
  assert.equal(counter.components.Counter.value, 20);
  host.close();
});

// RFC-003, "Semântica de step(N)": N ticks fixos, sem relógio; só com a sessão pausada.
test('host: step(N) on a paused session advances exactly N fixed ticks, whatever happened before', async () => {
  const host = await createSessionHost({ id: 's_test', root: game });
  type Status = { frame: number; revision: number; running: boolean; simTimeMs: number; tickRate: number; stepped: number };
  const st = (await host.call('status', {})) as Status;
  assert.deepEqual([st.frame, st.running], [0, false]);

  await host.call('resume', {});
  assert.equal(await errorCode(host.call('step', { frames: 1 })), 'session-running');
  const paused = (await host.call('pause', {})) as Status;
  const s = (await host.call('step', { frames: 60 })) as Status;
  assert.equal(s.frame, paused.frame + 60);
  assert.equal(s.stepped, 60);
  assert.equal(s.simTimeMs, (s.frame * 1000) / s.tickRate);
  assert.equal(s.revision, paused.revision + 1); // um step(N) = uma revision
  const counter = (await host.call('inspect', { entity: 'counter' })) as { components: { Counter: { value: number } } };
  assert.equal(counter.components.Counter.value, s.frame); // o system rodou uma vez por tick

  const zero = (await host.call('step', { frames: 0 })) as Status;
  assert.deepEqual([zero.frame, zero.revision], [s.frame, s.revision + 1]);
  assert.equal(await errorCode(host.call('step', { frames: -1 })), 'usage');
  assert.equal(await errorCode(host.call('step', { frames: 1.5 })), 'usage');
  host.close();
});

test('host: revision guard, typed input errors, query paging, events filter, world errors with source', async () => {
  const host = await createSessionHost({ id: 's_test', root: game });
  const { revision } = (await host.call('status', {})) as { revision: number };
  await host.call('step', { frames: 1, revision });
  assert.equal(await errorCode(host.call('step', { frames: 1, revision })), 'session-revision-stale');
  assert.equal(await errorCode(host.call('input', { action: 'nope', value: true })), 'input-invalid');
  assert.equal(await errorCode(host.call('input', { action: 'bump', value: 5 })), 'input-invalid');
  assert.equal(await errorCode(host.call('input', { action: 'bump', value: true, at: 0 })), 'input-invalid'); // passado
  assert.equal(await errorCode(host.call('inspect', { entity: 'ghost' })), 'entity-not-found');

  const held = (await host.call('input', { action: 'bump', value: true, frames: 3 })) as { scheduled: Array<{ frame: number; value: unknown }> };
  assert.deepEqual(held.scheduled.map((c) => [c.frame, c.value]), [[1, true], [4, false]]);

  const q = (await host.call('query', { with: 'Counter', limit: 1 })) as { total: number; entities: Array<{ id: string }>; next: string | null };
  assert.deepEqual([q.total, q.entities[0]!.id, q.next], [1, 'counter', null]);
  assert.equal(((await host.call('query', { with: 'Missing' })) as { total: number }).total, 0);

  await host.call('step', { frames: 20 });
  const ev = (await host.call('events', { filter: 'test.*', since: 5 })) as { events: Array<{ frame: number }> };
  assert.ok(ev.events.length > 0 && ev.events.every((e) => e.frame >= 5));

  await host.call('reset', { scene: 'crashing' });
  const err = await host.call('step', { frames: 10 }).catch((e: CliError) => e);
  assert.ok(err instanceof CliError);
  assert.equal(err.code, 'world-error');
  assert.match(err.fields.source ?? '', /crashing\.scene\.ts:5/);
  const st = (await host.call('status', {})) as { frame: number; error: { frame: number } };
  assert.equal(st.error.frame, 3);
  host.close();
});

test('cli: session start → step → inspect → stop, across processes, on loopback with a token', async () => {
  const root = mkdtempSync(join(here, '.tmp-session-'));
  try {
    cpSync(game, root, { recursive: true });
    const start = await vibe(root, 'session', 'start', '--seed', '2', '--idle', '1');
    assert.equal(start.code, 0, JSON.stringify(start.json));
    assert.equal(start.json.command, 'session start');
    assert.equal(start.json.frame, 0);
    const file = join(root, '.vibe/sessions', `${start.json.session}.json`);
    const info = JSON.parse(readFileSync(file, 'utf8'));
    assert.match(info.token, /^[0-9a-f]{48}$/);

    // Sem o token, a sessão recusa.
    const anon = await fetch(`http://127.0.0.1:${info.port}/rpc`, { method: 'POST', body: '{}' });
    assert.equal(anon.status, 401);

    const step = await vibe(root, 'session', 'step', '60');
    assert.equal(step.json.frame, 60);
    const inspect = await vibe(root, 'session', 'inspect', 'counter');
    assert.deepEqual(inspect.json.components, { Counter: { value: 60 } });
    const list = await vibe(root, 'session', 'list');
    assert.deepEqual(list.json.sessions.map((s: { id: string }) => s.id), [start.json.session]);
    assert.equal(list.json.sessions[0].token, undefined);

    assert.equal((await vibe(root, 'session', 'stop')).json.stopped, true);
    for (let i = 0; i < 50 && existsSync(file); i++) await new Promise((r) => setTimeout(r, 20));
    assert.equal(existsSync(file), false);
    const gone = await vibe(root, 'session', 'status');
    assert.equal(gone.json.error.code, 'session-not-found');
    const alive = () => { try { process.kill(info.pid, 0); return true; } catch { return false; } };
    for (let i = 0; i < 50 && alive(); i++) await new Promise((r) => setTimeout(r, 20));
    assert.equal(alive(), false); // sem processo zumbi
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('cli: session errors come from the closed list declared in help', async () => {
  const noProject = await vibe(here, 'session', 'start');
  assert.equal(noProject.code, 1);
  assert.equal(noProject.json.error.code, 'config-not-found');
  const declared = (await vibe(game, 'help', 'session', 'start')).json.commands[0].errors;
  assert.ok(noProject.json.error.code in declared);
});

test('cli: two-word commands show up in help and a bare group lists its subcommands', async () => {
  const tree = await vibe(game, 'help');
  assert.ok(tree.json.commands.some((c: { name: string }) => c.name === 'session step'));
  const one = await vibe(game, 'help', 'session', 'input');
  assert.equal(one.json.commands[0].name, 'session input');
  const bare = await vibe(game, 'session');
  assert.equal(bare.code, 2);
  assert.match(bare.json.error.expected, /session start/);
});
