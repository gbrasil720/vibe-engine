/** Fronteira client/server/shared (#16): no jogo pelo `vibe check` e nos pacotes headless da engine. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { main } from '@vibe-engine/cli';
import { checkBoundaries, roleOf } from '../src/boundary.ts';
import { walk } from '../src/project.ts';

const engine = fileURLToPath(new URL('../../../', import.meta.url));

function project(files: Record<string, string>): string {
  const root = mkdtempSync(join(tmpdir(), 'vibe-boundary-'));
  for (const [file, text] of Object.entries(files)) {
    mkdirSync(join(root, file, '..'), { recursive: true });
    writeFileSync(join(root, file), text);
  }
  return root;
}

test('roles come from the path: client/, server/, *.client.ts, *.server.ts; the rest is shared', () => {
  assert.equal(roleOf('src/client/hud.ts'), 'client');
  assert.equal(roleOf('src/net/lobby.server.ts'), 'server');
  assert.equal(roleOf('src/systems/move.system.ts'), 'shared');
});

test('violations: shared → client/server/browser/Node, client → server, server → browser; type imports are fine', () => {
  const root = project({
    'src/systems/move.system.ts': "import { draw } from '../client/fx.ts';\nimport { secret } from '../server/keys.ts';\nimport { createRenderer2D } from '@vibe-engine/renderer-2d';\nimport { readFileSync } from 'node:fs';\nimport type { Foo } from '../client/types.ts';\nexport const x = 1;\n",
    'src/systems/ui.system.ts': "// document.title in a comment is fine\nconst s = 'window.x';\nexport const y = document.title;\n",
    'src/client/fx.ts': "import { secret } from '../server/keys.ts';\nimport { World } from '@vibe-engine/core';\nexport const draw = () => document.body;\n",
    'src/server/keys.ts': "import { startGame } from '@vibe-engine/web';\nimport { readFileSync } from 'node:fs';\nexport const secret = 1;\n",
  });
  const found = checkBoundaries(root, walk(join(root, 'src'))).map((p) => `${p.file}:${p.line} ${p.target}`);
  assert.deepEqual(found.sort(), [
    'src/client/fx.ts:1 ../server/keys.ts',
    'src/server/keys.ts:1 @vibe-engine/web',
    'src/systems/move.system.ts:1 ../client/fx.ts',
    'src/systems/move.system.ts:2 ../server/keys.ts',
    'src/systems/move.system.ts:3 @vibe-engine/renderer-2d',
    'src/systems/move.system.ts:4 node:fs',
    'src/systems/ui.system.ts:3 document',
  ].sort());
});

test('vibe check reports boundary-violation with file and line', async () => {
  const root = project({
    'vibe.config.ts': "export default { dimension: '2d', physics: false };\n",
    'src/main.scene.ts': "import { defineScene } from '@vibe-engine/core';\nimport { tune } from './client/audio.ts';\nexport default defineScene({ systems: [], setup() {} });\n",
    'src/client/audio.ts': 'export const tune = 1;\n',
  });
  mkdirSync(join(root, 'node_modules/@vibe-engine'), { recursive: true });
  const { symlinkSync } = await import('node:fs');
  symlinkSync(join(engine, 'packages/core'), join(root, 'node_modules/@vibe-engine/core'));
  const out: string[] = [];
  const code = await main(['check', '--json'], { cwd: root, stdout: (s) => out.push(s), stderr: () => {} });
  const err = JSON.parse(out.join('')).error;
  assert.equal(code, 1);
  assert.equal(err.code, 'check-failed');
  assert.deepEqual(err.detail.problems.map((p: { code: string; source: string }) => [p.code, p.source]), [['boundary-violation', 'src/main.scene.ts:2']]);
});

test('the engine headless packages (core, 2d, 3d, net) never import browser or Node code', () => {
  for (const pkg of ['core', '2d', '3d', 'net']) {
    const root = join(engine, 'packages', pkg);
    assert.deepEqual(checkBoundaries(root, walk(join(root, 'src'))), [], `packages/${pkg}`);
  }
});
