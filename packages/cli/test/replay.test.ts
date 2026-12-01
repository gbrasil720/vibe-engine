import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { main } from '@vibe-engine/cli';
import { createSessionHost } from '../src/session-host.ts';

const here = fileURLToPath(new URL('.', import.meta.url));

async function vibe(cwd: string, ...argv: string[]) {
  const out: string[] = [];
  const code = await main([...argv, '--json'], { cwd, stdout: (s) => out.push(s), stderr: () => {} });
  return { code, json: JSON.parse(out.join('\n')) };
}

function copy() {
  const root = mkdtempSync(join(here, '.tmp-replay-'));
  cpSync(join(here, 'fixtures/game'), root, { recursive: true });
  return root;
}

test('run writes run.json + events/logs/inputs/trace; replay is the same until the code changes, then shows the first tick and field', async () => {
  const root = copy();
  try {
    const run = await vibe(root, 'run', '--frames', '90', '--seed', '4', '--inputs', join(here, 'fixtures/session-bump.json'));
    assert.equal(run.code, 0);
    const dir = join(root, run.json.artifacts);
    const meta = JSON.parse(readFileSync(join(dir, 'run.json'), 'utf8'));
    assert.deepEqual([meta.schema, meta.kind, meta.status, meta.scene, meta.seed, meta.frames, meta.hash], ['vibe.run/1', 'run', 'passed', 'counting', 4, 90, run.json.hash]);
    for (const f of ['events.ndjson', 'logs.ndjson', 'inputs.json', 'trace.json']) assert.ok(existsSync(join(dir, f)), f);
    assert.equal(readFileSync(join(dir, 'events.ndjson'), 'utf8').split('\n').length, run.json.events['test.ticked']);

    const same = await vibe(root, 'replay', run.json.runId);
    assert.equal(same.code, 0);
    assert.equal(same.json.same, true);
    assert.equal(same.json.hash, run.json.hash);

    // Mudança de mecânica: o contador sobe 2 por tick em vez de 1.
    const system = join(root, 'src/count.system.ts');
    writeFileSync(system, readFileSync(system, 'utf8').replace("? 10 : 1", "? 10 : 2"));
    // Outro processo: o módulo do system já está no cache deste (como na CLI de verdade, cada comando é um processo).
    const p = spawnSync(process.execPath, [join(here, '../src/bin.ts'), 'replay', run.json.runId, '--json'], { cwd: root, encoding: 'utf8' });
    const diverged = { code: p.status, json: JSON.parse(p.stdout) };
    assert.equal(diverged.code, 1);
    assert.equal(diverged.json.error.code, 'replay-diverged');
    const d = diverged.json.error.detail;
    assert.equal(d.firstDivergentFrame, 1);
    assert.equal(d.comparedAt, 60);
    assert.deepEqual(d.diff[0], { entity: 'counter', component: 'Counter', path: 'Counter.value', recorded: 69, now: 128 });
    assert.ok(d.firstEventDiff);

    const list = await vibe(root, 'runs');
    assert.equal(list.json.runs[0].runId, run.json.runId);
    assert.equal((await vibe(root, 'replay', 'r_nope')).json.error.code, 'run-not-found');
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('session save writes a run that replays to the same hash; vibe test writes assertions.json', async () => {
  const root = copy();
  try {
    const host = await createSessionHost({ id: 's_t', root, seed: 5 });
    await host.call('step', { frames: 10 });
    await host.call('input', { action: 'bump', press: true });
    const end = (await host.call('step', { frames: 15 })) as { hash: string };
    const saved = (await host.call('save', {})) as { runId: string };
    host.close();
    const replayed = await vibe(root, 'replay', saved.runId);
    assert.equal(replayed.json.same, true, JSON.stringify(replayed.json));
    assert.equal(replayed.json.hash, end.hash);

    const p = spawnSync(process.execPath, [join(here, '../src/bin.ts'), 'test', '--json'], { cwd: root, encoding: 'utf8', env: { ...process.env, NODE_TEST_CONTEXT: undefined } }); // node:test não roda run() aninhado
    const t = { code: p.status, json: JSON.parse(p.stdout) };
    assert.equal(t.code, 0);
    assert.ok(t.json.tests.length > 0);
    const assertions = JSON.parse(readFileSync(join(root, t.json.artifacts, 'assertions.json'), 'utf8'));
    assert.equal(assertions.length, t.json.tests.length);
    assert.equal((await vibe(root, 'replay', t.json.runId)).json.error.code, 'run-not-replayable');
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
