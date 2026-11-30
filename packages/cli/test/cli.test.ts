import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { main } from '@vibe-engine/cli';

const here = fileURLToPath(new URL('.', import.meta.url));

async function vibe(...argv: string[]) {
  const out: string[] = [];
  const err: string[] = [];
  const code = await main(argv, { cwd: here, stdout: (s) => out.push(s), stderr: (s) => err.push(s) });
  const text = out.join('\n');
  return { code, text, err: err.join('\n'), json: argv.includes('--json') ? JSON.parse(text) : undefined };
}

const GAME = ['--entry', 'fixtures/game.ts'];

test('run --json: frames, event counts, entities, hash; same seed and inputs give the same hash', async () => {
  const a = await vibe('run', '--headless', ...GAME, '--scene', 'counting', '--frames', '20', '--json');
  assert.equal(a.code, 0);
  assert.equal(a.json.schema, 'vibe.cli/1');
  assert.equal(a.json.command, 'run');
  assert.equal(a.json.frames, 20);
  assert.equal(a.json.simTimeMs, 20 * 1000 / 60);
  assert.deepEqual(a.json.events, { 'test.ticked': 4 });
  assert.deepEqual(a.json.entities, { counter: { Counter: { value: 20 } } });
  assert.match(a.json.hash, /^[0-9a-f]{8}$/);
  assert.ok(a.json.metrics.tickMs.p95 >= a.json.metrics.tickMs.p50);
  const b = await vibe('run', ...GAME, '--scene', 'counting', '--frames', '20', '--json');
  assert.equal(b.json.hash, a.json.hash);
});

test('--inputs replays recorded changes; --entities/--components filter the output', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'vibe-cli-'));
  const inputs = join(dir, 'inputs.json');
  writeFileSync(inputs, JSON.stringify([{ frame: 2, action: 'bump', value: true }, { frame: 3, action: 'bump', value: false }]));
  const r = await vibe('run', ...GAME, '--scene', 'counting', '--frames', '5', '--inputs', inputs, '--entities', 'counter', '--components', 'Counter', '--json');
  assert.equal(r.code, 0);
  assert.equal(r.json.entities.counter.Counter.value, 14); // 1 + 1 + 10 + 1 + 1

  writeFileSync(inputs, JSON.stringify([{ frame: 0, action: 'fly', value: true }]));
  const bad = await vibe('run', ...GAME, '--scene', 'counting', '--inputs', inputs, '--json');
  assert.equal(bad.code, 1);
  assert.equal(bad.json.error.code, 'inputs-invalid');
  assert.match(bad.json.error.hint, /known actions: bump/);

  writeFileSync(inputs, JSON.stringify([{ frame: -1, action: 'bump', value: true }]));
  assert.equal((await vibe('run', ...GAME, '--scene', 'counting', '--inputs', inputs, '--json')).json.error.detail.index, 0);
});

test('a system that throws gives world-error with the game file as source', async () => {
  const r = await vibe('run', ...GAME, '--scene', 'crashing', '--frames', '10', '--json');
  assert.equal(r.code, 1);
  assert.equal(r.json.error.code, 'world-error');
  assert.match(r.json.error.message, /system 'test\.boom' \(fixedUpdate, tick 3\) failed: kaboom/);
  assert.equal(r.json.error.source, 'fixtures/game.ts:20');
  assert.equal(r.json.error.detail.frame, 3);

  const human = await vibe('run', ...GAME, '--scene', 'crashing');
  assert.match(human.err, /error world-error: .*kaboom\n {2}at fixtures\/game\.ts:20/);
});

test('error codes: entry, scene, usage, unknown command', async () => {
  const cases: Array<[string[], string, number]> = [
    [['run', '--entry', 'nope.ts'], 'entry-not-found', 1],
    [['run', '--entry', 'fixtures/no-export.ts'], 'entry-invalid', 1],
    [['run', ...GAME], 'scene-not-found', 1], // two scenes, no --scene
    [['run', ...GAME, '--scene', 'level-9'], 'scene-not-found', 1],
    [['run', '--frames', 'abc'], 'usage', 2],
    [['run', '--frames', '-3', ...GAME, '--scene', 'counting'], 'usage', 2],
    [['run', '--fly'], 'usage', 2],
    [['dance'], 'unknown-command', 2],
  ];
  for (const [argv, code, exit] of cases) {
    const r = await vibe(...argv, '--json');
    assert.equal(r.json.error.code, code, argv.join(' '));
    assert.equal(r.code, exit, argv.join(' '));
    assert.equal(r.json.schema, 'vibe.cli/1');
    assert.equal(typeof r.json.error.message, 'string');
  }
  assert.deepEqual((await vibe('run', ...GAME, '--json')).json.error.detail, { scenes: ['counting', 'crashing'] });
});

test('help --tree --json describes every command from the registry, with its closed error codes', async () => {
  const tree = await vibe('help', '--tree', '--json');
  assert.equal(tree.code, 0);
  assert.deepEqual(tree.json.commands.map((c: { name: string }) => c.name), ['run', 'help']);
  const run = tree.json.commands[0];
  assert.equal(run.flags.frames.type, 'number');
  assert.equal(run.flags.json.type, 'boolean');
  assert.ok('world-error' in run.errors && 'usage' in run.errors);
  assert.ok('hash' in run.output);
  assert.deepEqual((await vibe('help', 'run', '--json')).json.commands, [run]);
  assert.deepEqual((await vibe('run', '--help', '--json')).json.commands, [run]);
  assert.match((await vibe()).text, /run +Run a scene/);
});

test('the bin runs the 2D demo headless (real Rapier, TS entry)', () => {
  const root = fileURLToPath(new URL('../../..', import.meta.url));
  const text = execFileSync(process.execPath, ['packages/cli/src/bin.ts', 'run', '--headless', '--entry', 'packages/web/demo/game.ts', '--frames', '90', '--entities', 'player', '--json'], { cwd: root, encoding: 'utf8' });
  const out = JSON.parse(text);
  assert.equal(out.scene, 'level-1');
  assert.equal(out.events['physics.collision-enter'], 1); // o player cai e encosta no chão
  assert.ok('Grounded' in out.entities.player);
});
