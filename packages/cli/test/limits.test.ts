import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { main } from '@vibe-engine/cli';
import { resolveLimits } from '../src/limits.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const bin = join(here, '../src/bin.ts');

async function vibe(cwd: string, ...argv: string[]) {
  const out: string[] = [];
  const code = await main([...argv, '--json'], { cwd, env: {}, stdout: (s) => out.push(s), stderr: () => {} });
  return { code, json: JSON.parse(out.join('\n')) };
}

/** Cópia do fixture com uma cena lenta (2 ms por tick), uma que trava no tick 2 e um config opcional para `agent`. */
function project(agent?: string) {
  const root = mkdtempSync(join(here, '.tmp-limits-'));
  cpSync(join(here, 'fixtures/game'), root, { recursive: true });
  const scene = (body: string) => `import { defineScene, defineSystem } from '@vibe-engine/core';\nconst S = defineSystem('test.s', { update({ time }) { ${body} } });\nexport default defineScene({ systems: [S] });\n`;
  writeFileSync(join(root, 'src/scenes/spinning.scene.ts'), scene('const t = performance.now(); while (performance.now() - t < 2) {}'));
  writeFileSync(join(root, 'src/scenes/hanging.scene.ts'), scene('if (time.tick === 2) for (;;) {}'));
  if (agent) {
    const file = join(root, 'vibe.config.ts');
    writeFileSync(file, readFileSync(file, 'utf8').replace('physics: false,', `physics: false,\n  agent: ${agent},`));
  }
  return root;
}

const policyLog = (root: string) => readFileSync(join(root, '.vibe/policy.ndjson'), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
const runMeta = (root: string, artifacts: string) => JSON.parse(readFileSync(join(root, artifacts, 'run.json'), 'utf8'));

test('limits come from the flag, then agent.limits, then the agent-mode default; 0 turns one off', () => {
  const config = { dimension: '2d' as const };
  assert.deepEqual(resolveLimits('run', {}, config, false), { timeout: 0, cpu: 0 });
  assert.deepEqual(resolveLimits('run', {}, config, true), { timeout: 300, cpu: 300 });
  assert.deepEqual(resolveLimits('session', { timeout: 0 }, config, true), { timeout: 0, cpu: 600 });
  assert.deepEqual(resolveLimits('test', {}, { ...config, agent: { limits: { timeout: 9, cpu: 9 } } }, false), { timeout: 9, cpu: 0 });
  assert.throws(() => resolveLimits('run', { timeout: -1 }, config, false), /seconds >= 0/);
});

test('vibe run: --timeout and --max-cpu stop between ticks with limit-exceeded, the partial run and a policy log line', async () => {
  const root = project("{ limits: { cpu: 0.3 } }");
  try {
    const wall = await vibe(root, 'run', '--scene', 'spinning', '--frames', '100000', '--timeout', '0.3', '--max-cpu', '0');
    assert.equal(wall.code, 1);
    assert.equal(wall.json.error.code, 'limit-exceeded');
    assert.equal(wall.json.error.detail.limit, 'timeout');
    assert.ok(wall.json.error.detail.frame > 0 && wall.json.error.detail.frame < 100000);
    const meta = runMeta(root, wall.json.error.detail.artifacts);
    assert.equal(meta.status, 'error');
    assert.equal(meta.frames, wall.json.error.detail.frame);
    assert.match(meta.error.message, /wall time limit of 0.3 s exceeded/);

    const cpu = await vibe(root, 'run', '--scene', 'spinning', '--frames', '100000'); // agent.limits.cpu, sem modo agente
    assert.equal(cpu.json.error.detail.limit, 'cpu');
    assert.equal((await vibe(root, 'run', '--frames', '5', '--max-cpu', '0')).code, 0);

    assert.deepEqual(policyLog(root).map((e) => [e.kind, e.command, e.limit]), [['limit-exceeded', 'run', 'timeout'], ['limit-exceeded', 'run', 'cpu']]);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('vibe run: a tick that never ends is killed by the watchdog, with the reason on stderr and in the policy log', () => {
  const root = project();
  try {
    const r = spawnSync(process.execPath, [bin, 'run', '--scene', 'hanging', '--frames', '10', '--timeout', '0.5'], { cwd: root, encoding: 'utf8', timeout: 20_000 });
    assert.equal(r.signal, 'SIGKILL');
    assert.match(r.stderr, /error limit-exceeded: vibe run: wall time limit of 0.5 s exceeded and the process stopped answering/);
    const [entry] = policyLog(root);
    assert.deepEqual([entry.kind, entry.command, entry.limit, entry.killed], ['limit-exceeded', 'run', 'timeout', true]);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('vibe test --timeout: kills the test processes, fails with limit-exceeded and writes the partial report', () => {
  const root = project();
  try {
    writeFileSync(join(root, 'tests/slow.test.ts'), "import { test } from 'node:test';\ntest('never ends', () => { for (;;) {} });\n");
    const { NODE_TEST_CONTEXT: _, ...env } = process.env;
    const r = spawnSync(process.execPath, [bin, 'test', '--timeout', '1.5', '--json'], { cwd: root, env, encoding: 'utf8', timeout: 30_000 });
    assert.equal(r.status, 1);
    const { error } = JSON.parse(r.stdout);
    assert.equal(error.code, 'limit-exceeded');
    assert.equal(error.detail.limit, 'timeout');
    assert.ok(error.detail.tests.some((t: { file: string; status: string }) => t.file === 'tests/slow.test.ts' && t.status === 'fail'));
    assert.equal(runMeta(root, error.detail.artifacts).status, 'error');
    assert.equal(policyLog(root)[0].command, 'test');
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('vibe session: the step that runs out answers limit-exceeded, saves the run and closes the session', async () => {
  const root = project();
  try {
    const start = await vibe(root, 'session', 'start', '--scene', 'spinning', '--timeout', '2');
    assert.equal(start.code, 0, JSON.stringify(start.json));
    const step = await vibe(root, 'session', 'step', '100000');
    assert.equal(step.json.error.code, 'limit-exceeded');
    assert.equal(step.json.error.detail.closed, true);
    const meta = runMeta(root, step.json.error.detail.artifacts);
    assert.deepEqual([meta.kind, meta.status], ['session', 'error']);
    const file = join(root, '.vibe/sessions', `${start.json.session}.json`);
    for (let i = 0; i < 100 && existsSync(file); i++) await new Promise((r) => setTimeout(r, 20));
    assert.equal(existsSync(file), false);
    assert.deepEqual(policyLog(root).map((e) => [e.kind, e.command]), [['limit-exceeded', 'session']]);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('vibe session: an idle session past its --timeout closes itself and leaves the run', async () => {
  const root = project();
  try {
    const start = await vibe(root, 'session', 'start', '--timeout', '1');
    assert.equal(start.code, 0, JSON.stringify(start.json));
    const file = join(root, '.vibe/sessions', `${start.json.session}.json`);
    for (let i = 0; i < 150 && existsSync(file); i++) await new Promise((r) => setTimeout(r, 20));
    assert.equal(existsSync(file), false);
    assert.equal((await vibe(root, 'session', 'status')).json.error.code, 'session-not-found');
    assert.equal((await vibe(root, 'runs')).json.runs[0].status, 'error');
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
