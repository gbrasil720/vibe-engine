import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { main } from '@vibe-engine/cli';

const here = fileURLToPath(new URL('.', import.meta.url));
const game = join(here, '../../../templates/platformer-2d');

async function vibe(...argv: string[]) {
  const out: string[] = [];
  const code = await main([...argv, '--json'], { cwd: game, stdout: (s) => out.push(s), stderr: () => {} });
  return { code, json: JSON.parse(out.join('\n')) };
}

test('screenshot: PNG of tick N with the same hash as vibe run; --compare passes on itself and fails with a diff on a change', { timeout: 120_000 }, async (t) => {
  const tmp = mkdtempSync(join(here, '.tmp-shot-'));
  try {
    const shot = await vibe('screenshot', '--scene', 'level-1', '--frames', '30', '--out', join(tmp, 'a.png'), '--compare', join(tmp, 'ref.png'), '--update');
    if (shot.json.error?.code === 'screenshot-unavailable' && !process.env.CI) return t.skip('Chromium not installed (pnpm exec playwright install chromium)');
    assert.equal(shot.code, 0, JSON.stringify(shot.json));
    assert.equal(shot.json.frame, 30);
    assert.deepEqual([shot.json.width, shot.json.height], [960, 540]);
    assert.equal(readFileSync(join(tmp, 'a.png')).subarray(1, 4).toString(), 'PNG');
    assert.equal(shot.json.compare.updated, true);
    assert.deepEqual(shot.json.consoleErrors, []);

    const run = await vibe('run', '--scene', 'level-1', '--frames', '30', '--no-artifacts');
    assert.equal(shot.json.hash, run.json.hash); // o browser simula igual ao headless

    const same = await vibe('screenshot', '--scene', 'level-1', '--frames', '30', '--out', join(tmp, 'b.png'), '--compare', join(tmp, 'ref.png'));
    assert.equal(same.code, 0, JSON.stringify(same.json));
    assert.equal(same.json.compare.passed, true);

    // Outra cena como "referência": quase todos os pixels diferem.
    writeFileSync(join(tmp, 'other.png'), readFileSync(join(tmp, 'a.png')));
    const menu = await vibe('screenshot', '--scene', 'main-menu', '--out', join(tmp, 'c.png'), '--compare', join(tmp, 'other.png'));
    assert.equal(menu.code, 1);
    assert.equal(menu.json.error.code, 'screenshot-mismatch');
    assert.ok(menu.json.error.detail.compare.ratio > 0.1);
    assert.ok(existsSync(join(game, menu.json.error.detail.diff)));
    assert.equal((await vibe('screenshot', '--compare', join(tmp, 'missing.png'))).json.error.code, 'baseline-missing');
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});
