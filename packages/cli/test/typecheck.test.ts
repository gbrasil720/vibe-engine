import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { main } from '@vibe-engine/cli';

const here = fileURLToPath(new URL('.', import.meta.url));

test('check reports TypeScript errors with file, line and column; --no-types skips the typecheck', async () => {
  const root = mkdtempSync(join(here, '.tmp-types-'));
  try {
    cpSync(join(here, 'fixtures/game'), root, { recursive: true });
    writeFileSync(join(root, 'src/broken.ts'), "export const speed: number = 1;\nexport const name: number = 'slime';\n");
    const out: string[] = [];
    const code = await main(['check', '--json'], { cwd: root, stdout: (s) => out.push(s), stderr: () => {} });
    const json = JSON.parse(out.join(''));
    assert.equal(code, 1);
    assert.equal(json.error.code, 'check-failed');
    const [first] = json.error.detail.problems;
    assert.equal(first.code, 'type-error');
    assert.equal(first.source, 'src/broken.ts:2:14');
    assert.match(first.message, /TS2322/);

    const skipped: string[] = [];
    assert.equal(await main(['check', '--no-types', '--json'], { cwd: root, stdout: (s) => skipped.push(s), stderr: () => {} }), 0);
    assert.equal(JSON.parse(skipped.join('')).typecheck, 'skipped (--no-types)');
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
