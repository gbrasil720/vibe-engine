/** `vibe create`, `vibe dev` e `vibe build` (#26, #27, #29), de ponta a ponta. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { main, loadProject, vibePlugin } from '@vibe-engine/cli';

const engine = fileURLToPath(new URL('../../../', import.meta.url));
const bin = join(engine, 'packages/cli/src/bin.ts');

async function vibeAt(cwd: string, ...argv: string[]) {
  const out: string[] = [];
  const code = await main([...argv, '--json'], { cwd, stdout: (s) => out.push(s), stderr: () => {} });
  return { code, json: JSON.parse(out.join('\n')) };
}

test('create: a project from the 3D template installs, passes vibe check and runs headless', async () => {
  const tmp = mkdtempSync(join(tmpdir(), 'vibe-create-'));
  const { code, json } = await vibeAt(tmp, 'create', 'my-game', '--template', 'arena-3d');
  assert.equal(code, 0);
  assert.deepEqual(json.next, ['cd my-game', 'pnpm install', 'pnpm dev']);
  const dir = join(tmp, 'my-game');
  const pkg = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'));
  assert.equal(pkg.name, 'my-game');
  assert.match(pkg.dependencies['@vibe-engine/core'], /^link:.*packages[\\/]core$/);
  assert.match(readFileSync(join(dir, 'vibe.config.ts'), 'utf8'), /name: 'my-game'/);
  assert.ok(!existsSync(join(dir, 'node_modules')) && existsSync(join(dir, 'AGENTS.md')) && existsSync(join(dir, 'assets/models/character.glb')));

  execFileSync('pnpm', ['install', '--offline', '--ignore-workspace'], { cwd: dir, stdio: 'ignore' });
  const check = JSON.parse(execFileSync(process.execPath, [bin, 'check', '--json'], { cwd: dir, encoding: 'utf8' }));
  assert.equal(check.ok, true);

  assert.equal((await vibeAt(tmp, 'create', 'my-game')).json.error.code, 'dir-exists');
  assert.equal((await vibeAt(tmp, 'create', 'My Game')).json.error.code, 'name-invalid');
  assert.equal((await vibeAt(tmp, 'create', 'x', '--template', 'nope')).json.error.code, 'template-not-found');
});

test('dev: with no index.html, the page and the entry are generated from vibe.config.ts and src/', async () => {
  const root = join(engine, 'templates/platformer-2d');
  const { createServer } = await import('vite');
  const server = await createServer({ root, configFile: false, logLevel: 'silent', plugins: [vibePlugin(root, (await loadProject(root)).config)], server: { port: 0 } });
  await server.listen();
  try {
    const base = server.resolvedUrls!.local[0]!;
    const html = await (await fetch(base)).text();
    assert.match(html, /<div id="game">/);
    assert.match(html, /src="\/@vibe\/entry\.ts"/);
    const entry = await (await fetch(new URL('@vibe/entry.ts', base))).text();
    assert.match(entry, /createRenderer2D/);
    assert.match(entry, /bootGame/);
    assert.match(entry, /controls\.input\.ts/);
    assert.match(entry, /shaderSources:/);
  } finally {
    await server.close();
  }
});

test('build: index.html + JS + assets with relative paths (runs from any folder)', async () => {
  const root = join(engine, 'templates/platformer-2d');
  const out = mkdtempSync(join(tmpdir(), 'vibe-build-'));
  const { code, json } = await vibeAt(root, 'build', '--out', out);
  assert.equal(code, 0, JSON.stringify(json));
  const files = json.files.map((f: { file: string }) => f.file);
  assert.ok(files.includes('index.html'));
  assert.ok(files.some((f: string) => f.endsWith('.js')));
  assert.ok(files.some((f: string) => /characters-.*\.png$/.test(f)), 'sprite sheet emitted');
  assert.ok(files.some((f: string) => /music-theme-.*\.wav$/.test(f)), 'audio emitted');
  assert.match(readFileSync(join(out, 'index.html'), 'utf8'), /src="\.\/assets\//);
  assert.equal((await vibeAt(root, 'build', '--target', 'steam')).json.error.code, 'usage');
});

test('dev game server: simultaneous restarts (several files saved at once) leave exactly one fresh server on the port', async () => {
  const { gameServer } = await import('../src/web.ts');
  const { connectWebSocket } = await import('@vibe-engine/net');
  const root = join(engine, 'templates/shooter-2d-pvp');
  const port = 18000 + Math.floor(Math.random() * 1000);
  const lines: string[] = [];
  const g = gameServer(root, port, { log: (l) => lines.push(l), debounceMs: 50 });
  const listening = async () => { for (let i = 0; i < 60; i++) { try { const l = await connectWebSocket(`ws://127.0.0.1:${port}`, { timeoutMs: 500 }); l.close(); return true; } catch { await new Promise((r) => setTimeout(r, 100)); } } return false; };
  try {
    assert.ok(await listening(), 'first server up');
    await Promise.all([g.restart(), g.restart(), g.restart()]); // como 3 arquivos mudando no mesmo instante
    assert.ok(await listening(), 'server up after the restarts');
    assert.equal(g.running, 1, 'one child process');
    assert.ok(!lines.some((l) => /port-in-use/.test(l)), `no orphan holding the port:\n${lines.join('\n')}`);
  } finally {
    await g.close();
  }
  assert.equal(g.running, 0);
});

test('dev: editing a game file regenerates the entry, so the browser gets the new game version (no version-mismatch with the restarted server)', async () => {
  const src = join(engine, 'templates/shooter-2d-pvp');
  const tmp = mkdtempSync(join(tmpdir(), 'vibe-dev-version-'));
  const { cpSync, writeFileSync, readFileSync: read, symlinkSync } = await import('node:fs');
  cpSync(src, tmp, { recursive: true, filter: (p) => !p.includes('node_modules') });
  symlinkSync(join(src, 'node_modules'), join(tmp, 'node_modules'));
  const { createServer } = await import('vite');
  const server = await createServer({ root: tmp, configFile: false, logLevel: 'silent', plugins: [vibePlugin(tmp, (await loadProject(tmp)).config)], server: { port: 0 } });
  await server.listen();
  try {
    const base = server.resolvedUrls!.local[0]!;
    const version = async () => /version: "([0-9a-f]+)"/.exec(await (await fetch(new URL('@vibe/entry.ts', base))).text())?.[1];
    const before = await version();
    const file = join(tmp, 'src/systems/view.system.ts');
    writeFileSync(file, `${read(file, 'utf8')}\n// edit\n`);
    server.watcher.emit('change', file);
    await new Promise((r) => setTimeout(r, 300));
    const after = await version();
    assert.ok(before && after && before !== after, `entry version changed (${before} → ${after})`);
  } finally {
    await server.close();
  }
});

test('build (multiplayer): a one-file server that runs with no node_modules and serves the page, /health and the WebSocket on one port', async () => {
  const { spawn } = await import('node:child_process');
  const { cpSync } = await import('node:fs');
  const { connectWebSocket } = await import('@vibe-engine/net');
  const root = join(engine, 'templates/shooter-2d-pvp');
  const out = mkdtempSync(join(tmpdir(), 'vibe-build-net-'));
  const { code, json } = await vibeAt(root, 'build', '--out', out);
  assert.equal(code, 0, JSON.stringify(json));
  assert.ok(json.server.endsWith(join('server', 'server.mjs')));
  assert.ok(existsSync(join(out, 'Dockerfile')) && existsSync(join(out, 'DEPLOY.md')) && existsSync(join(out, 'client', 'index.html')));
  const clean = mkdtempSync(join(tmpdir(), 'vibe-deploy-')); // máquina "limpa": sem node_modules
  cpSync(out, clean, { recursive: true });
  const port = 19000 + Math.floor(Math.random() * 1000);
  const child = spawn(process.execPath, [join(clean, 'server', 'server.mjs')], { env: { ...process.env, PORT: String(port), HOST: '127.0.0.1' }, cwd: clean, stdio: ['ignore', 'pipe', 'pipe'] });
  try {
    const ready = await new Promise<string>((resolve, reject) => { child.stdout!.on('data', (d) => resolve(String(d))); child.stderr!.on('data', (d) => reject(new Error(String(d)))); setTimeout(() => reject(new Error('server did not start')), 15000); });
    assert.match(ready, /vibe server listening/);
    const base = `http://127.0.0.1:${port}`;
    assert.match(await (await fetch(base)).text(), /<div id="game">/);
    assert.deepEqual((await (await fetch(`${base}/health`)).json()).rooms.map((r: { id: string }) => r.id), ['arena-1', 'arena-2', 'arena-3']); // open: 3 no arena.room.ts do shooter
    assert.equal((await fetch(`${base}/..%2f..%2fetc/passwd`)).status === 200, false, 'no files outside client/');
    const link = await connectWebSocket(`ws://127.0.0.1:${port}/ws`);
    link.send({ t: 'rooms' });
    let rooms: unknown[] = [];
    for (let i = 0; i < 20 && !rooms.length; i++) { await new Promise((r) => setTimeout(r, 50)); rooms = link.receive(); }
    assert.equal((rooms[0] as { t: string }).t, 'rooms', 'the lobby answers over the same port');
    link.close();
  } finally {
    child.kill();
  }
});
