/** Contexto de agente nos projetos (#67): AGENTS.md com o bloco versionado, vibe agents update/check e vibe docs. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { main } from '@vibe-engine/cli';

const VERSION = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version as string;

async function vibeAt(cwd: string, ...argv: string[]) {
  const out: string[] = [];
  const code = await main([...argv, '--json'], { cwd, stdout: (s) => out.push(s), stderr: () => {} });
  return { code, json: JSON.parse(out.join('\n')) };
}

test('create writes AGENTS.md (header, versioned engine block, project notes) and CLAUDE.md; agents check/update keep the block in sync', async () => {
  const tmp = mkdtempSync(join(tmpdir(), 'vibe-agents-'));
  try {
    assert.equal((await vibeAt(tmp, 'create', 'my-game')).code, 0);
    const dir = join(tmp, 'my-game');
    const file = join(dir, 'AGENTS.md');
    const doc = readFileSync(file, 'utf8');
    assert.match(doc, /^# .+instructions for AI agents/);
    assert.ok(doc.includes(`<!-- vibe-engine:begin v${VERSION} (`), 'engine version in the begin marker');
    assert.ok(doc.includes('node_modules/@vibe-engine/cli/docs/'));
    assert.ok(doc.indexOf('<!-- vibe-engine:end -->') < doc.indexOf('## This project'), 'project notes after the block');
    assert.match(readFileSync(join(dir, 'CLAUDE.md'), 'utf8'), /^@AGENTS\.md/);

    const ok = await vibeAt(dir, 'agents', 'check');
    assert.deepEqual([ok.code, ok.json.ok, ok.json.version], [0, true, VERSION]);

    // Engine "atualizada": bloco velho + notas do dev fora do bloco. update troca só o bloco.
    const edited = doc.replace(`begin v${VERSION}`, 'begin v0.0.1').replace('### Safety', '### Safety (old)') + '\nMy own note.\n';
    writeFileSync(file, edited);
    const stale = await vibeAt(dir, 'agents', 'check');
    assert.deepEqual([stale.code, stale.json.error.code, stale.json.error.hint], [1, 'agents-stale', 'vibe agents update']);
    const up = await vibeAt(dir, 'agents', 'update');
    assert.deepEqual([up.code, up.json.changed, up.json.version], [0, true, VERSION]);
    assert.equal(readFileSync(file, 'utf8'), doc + '\nMy own note.\n');
    assert.equal((await vibeAt(dir, 'agents', 'update')).json.changed, false);

    writeFileSync(file, '# no block\n');
    assert.equal((await vibeAt(dir, 'agents', 'check')).json.error.code, 'agents-markers-missing');
    rmSync(file);
    assert.equal((await vibeAt(dir, 'agents', 'update')).json.error.code, 'agents-missing');
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});

test('docs show prints the index or a topic; docs search finds lines across topics', async () => {
  const cwd = tmpdir();
  const index = await vibeAt(cwd, 'docs', 'show');
  assert.equal(index.json.topic, 'index');
  assert.equal(index.json.version, VERSION);
  // Todo tópico listado no índice existe.
  const listed = [...index.json.text.matchAll(/^\| `([a-z-]+)` \|/gm)].map((m: RegExpMatchArray) => m[1]!);
  assert.ok(listed.length >= 10);
  for (const topic of listed) assert.equal((await vibeAt(cwd, 'docs', 'show', topic)).code, 0, topic);
  assert.match((await vibeAt(cwd, 'docs', 'show', 'ecs')).json.text, /defineSystem/);
  assert.equal((await vibeAt(cwd, 'docs', 'show', 'nope')).json.error.code, 'doc-not-found');

  const found = await vibeAt(cwd, 'docs', 'search', 'raycast BY');
  assert.ok(found.json.matches.some((m: { topic: string }) => m.topic === 'physics'));
  assert.ok(found.json.matches.every((m: { text: string }) => /raycast/i.test(m.text) && /by/i.test(m.text)));
  assert.equal((await vibeAt(cwd, 'docs', 'search', 'raycast', '--limit', '1')).json.matches.length, 1);
  assert.deepEqual((await vibeAt(cwd, 'docs', 'search', 'zzqx')).json.matches, []);
});
