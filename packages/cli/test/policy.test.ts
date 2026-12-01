import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { main } from '@vibe-engine/cli';

const here = fileURLToPath(new URL('.', import.meta.url));
const game = join(here, 'fixtures/game');

async function vibe(cwd: string, env: Record<string, string>, ...argv: string[]) {
  const out: string[] = [];
  const code = await main([...argv, '--json'], { cwd, env, stdout: (s) => out.push(s), stderr: () => {} });
  return { code, json: JSON.parse(out.join('\n')) };
}

const agent = { VIBE_AGENT: '1' };

/** Cópia do fixture (dentro do repo, para resolver @vibe-engine/*) com outro `agent` no config. */
function project(agentConfig?: string) {
  const root = mkdtempSync(join(here, '.tmp-policy-'));
  cpSync(game, root, { recursive: true });
  if (agentConfig) {
    const file = join(root, 'vibe.config.ts');
    writeFileSync(file, readFileSync(file, 'utf8').replace('physics: false,', `physics: false,\n  agent: ${agentConfig},`));
  }
  return root;
}

const policyLog = (root: string) => readFileSync(join(root, '.vibe/policy.ndjson'), 'utf8').trim().split('\n').map((l) => JSON.parse(l));

test('agent mode, default capabilities: run is allowed; create, --host and writes outside the project are blocked and logged', async () => {
  const root = project();
  try {
    assert.equal((await vibe(root, {}, 'run', '--frames', '1', '--no-artifacts')).code, 0);
    assert.equal((await vibe(root, agent, 'run', '--frames', '1', '--no-artifacts')).code, 0);

    const created = await vibe(root, agent, 'create', 'other-game');
    assert.equal(created.code, 1);
    assert.equal(created.json.error.code, 'capability-denied');
    assert.match(created.json.error.message, /vibe create needs the 'create' capability/);
    assert.deepEqual(created.json.error.detail.granted, ['read', 'write:src', 'write:tests', 'run', 'test', 'build:web', 'build:server']);

    const host = await vibe(root, agent, 'dev', '--host');
    assert.equal(host.json.error.code, 'capability-denied');
    assert.match(host.json.error.message, /--host needs the 'network' capability/);

    const outside = await vibe(root, agent, 'run', '--frames', '1', '--save-dir', '../saves');
    assert.equal(outside.json.error.code, 'capability-denied');
    assert.match(outside.json.error.message, /--save-dir \.\.\/saves writes outside the project/);
    assert.equal((await vibe(root, agent, 'run', '--frames', '1', '--save-dir', 'saves', '--no-artifacts')).code, 0);

    const log = policyLog(root);
    assert.deepEqual(log.map((e) => [e.kind, e.command]), [['capability-denied', 'create'], ['capability-denied', 'dev'], ['capability-denied', 'run']]);
    assert.equal(log[0].capability, 'create');
    assert.match(log[2].reason, /writes outside the project/);
    assert.ok(!Number.isNaN(Date.parse(log[0].at)));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('agent mode: vibe.config.ts > agent.capabilities replaces the default; unknown names fail closed', async () => {
  const readOnly = project("{ capabilities: ['read'] }");
  const typo = project("{ capabilities: ['read', 'deploy'] }");
  try {
    assert.equal((await vibe(readOnly, agent, 'info')).code, 0);
    const run = await vibe(readOnly, agent, 'run', '--frames', '1');
    assert.equal(run.json.error.code, 'capability-denied');
    assert.equal(run.json.error.detail.capability, 'run');
    assert.equal((await vibe(readOnly, {}, 'run', '--frames', '1', '--no-artifacts')).code, 0); // humano: sem policy

    const bad = await vibe(typo, agent, 'info');
    assert.equal(bad.json.error.code, 'capability-denied');
    assert.deepEqual(bad.json.error.detail.unknown, ['deploy']);
  } finally {
    rmSync(readOnly, { recursive: true, force: true });
    rmSync(typo, { recursive: true, force: true });
  }
});
