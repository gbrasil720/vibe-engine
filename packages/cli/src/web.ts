/** `vibe dev` (preview no browser) e `vibe build` (site estático), os dois pelo Vite com o plugin da engine. */
import { readdirSync, statSync } from 'node:fs';
import { spawn, type ChildProcess } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { join, relative, resolve } from 'node:path';
import { CliError, defineCommand } from './registry.ts';
import { PROJECT_ERRORS, loadProject } from './project.ts';
import { DEFAULT_NET_PORT, hasOwnHtml, vibePlugin } from './vite-plugin.ts';

export const dev = defineCommand<{ url: string; dimension: string; scene: string; entry: string; server: string | null }>({
  name: 'dev',
  summary: 'Open the game in the browser (localhost) with the discovered scenes; a code change restarts the session and says so in the log',
  flags: {
    port: { type: 'number', default: 5173, doc: 'port (fails if taken)' },
    host: { type: 'boolean', default: false, doc: 'listen on the network too (to open on a phone)' },
  },
  output: { url: 'where the game is', dimension: '2d or 3d', scene: 'first scene', entry: "'generated' (no index.html) or 'index.html'", server: 'multiplayer: ws:// of the game server (restarted on every code change), or null' },
  errors: { ...PROJECT_ERRORS, 'port-in-use': 'the port is taken (another vibe dev?)' },
  async run({ flags, io }) {
    const project = await loadProject(io.cwd); // mesmos erros do vibe run antes de subir o servidor
    const { createServer } = await import('vite');
    const game = project.config.net ? gameServer(io.cwd, project.config.net.port ?? DEFAULT_NET_PORT) : null;
    const server = await createServer({ root: io.cwd, configFile: false, plugins: [vibePlugin(io.cwd, project.config, game ? { onCodeChange: () => game.restart() } : {})], server: { port: flags.port as number, strictPort: true, host: flags.host as boolean }, logLevel: 'warn' });
    try {
      await server.listen();
    } catch (err) {
      await server.close();
      if ((err as { code?: string }).code === 'EADDRINUSE' || /in use/i.test((err as Error).message)) throw new CliError('port-in-use', `port ${flags.port} is in use`, { hint: `vibe dev --port ${(flags.port as number) + 1}` });
      throw err;
    }
    const url = server.resolvedUrls?.local[0] ?? `http://localhost:${flags.port}/`;
    return { url, dimension: project.config.dimension, scene: project.config.startScene ?? project.scenes[0]?.id ?? '', entry: hasOwnHtml(io.cwd) ? 'index.html' : 'generated', server: game ? `ws://127.0.0.1:${game.port}` : null };
  },
  human: (o) => `vibe dev: ${o.url}  (${o.dimension}, scene ${o.scene}${o.entry === 'index.html' ? ', using index.html' : ''})${o.server ? `\ngame server: ${o.server} (open the URL in two tabs to play against yourself)` : ''}\nediting src/ restarts the session; Ctrl+C stops`,
});

interface BuiltFile { file: string; bytes: number }

export const build = defineCommand<{ outDir: string; files: BuiltFile[]; bytes: number }>({
  name: 'build',
  summary: 'Build the game as a static site (index.html + JS + assets) that runs from any folder or static host',
  flags: {
    target: { type: 'string', default: 'web', doc: "only 'web' for now" },
    out: { type: 'string', default: 'dist', doc: 'output folder (emptied first)' },
  },
  output: { outDir: 'output folder', files: 'each file with bytes', bytes: 'total' },
  errors: { ...PROJECT_ERRORS, 'build-failed': 'the bundler failed (message and source in the error)' },
  async run({ flags, io }) {
    if (flags.target !== 'web') throw new CliError('usage', `unknown target '${flags.target}'`, { expected: 'web' });
    const project = await loadProject(io.cwd);
    const outDir = resolve(io.cwd, flags.out as string);
    const { build: viteBuild } = await import('vite');
    try {
      await viteBuild({ root: io.cwd, configFile: false, base: './', logLevel: 'warn', plugins: [vibePlugin(io.cwd, project.config)], build: { outDir, emptyOutDir: true, target: 'es2022', assetsInlineLimit: 0, chunkSizeWarningLimit: 8192 } });
    } catch (err) {
      const e = err as Error & { id?: string };
      throw new CliError('build-failed', e.message.split('\n')[0]!, { ...(e.id ? { source: relative(io.cwd, e.id) } : {}) });
    }
    const files = list(outDir).map((f) => ({ file: relative(outDir, f), bytes: statSync(f).size }));
    return { outDir: relative(io.cwd, outDir) || '.', files, bytes: files.reduce((n, f) => n + f.bytes, 0) };
  },
  human: (o) => `${o.files.map((f) => `  ${f.file.padEnd(48)} ${(f.bytes / 1024).toFixed(1).padStart(8)} kB`).join('\n')}\nbuilt ${o.files.length} files, ${(o.bytes / 1024 / 1024).toFixed(2)} MB → ${o.outDir}/ (open with any static server)`,
});

function list(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name)).flatMap((e) => (e.isDirectory() ? list(join(dir, e.name)) : [join(dir, e.name)]));
}

/** Servidor do jogo como processo filho (`vibe serve`): reiniciar é a única forma de o Node pegar o código novo. */
function gameServer(root: string, port: number) {
  const bin = fileURLToPath(new URL('./bin.ts', import.meta.url));
  let child: ChildProcess | null = null;
  const prefix = (chunk: Buffer) => String(chunk).trimEnd().split('\n').map((l) => `[server] ${l}`).join('\n');
  const start = () => {
    const c = spawn(process.execPath, [bin, 'serve', '--port', String(port)], { cwd: root, stdio: ['ignore', 'pipe', 'pipe'] });
    c.stdout!.on('data', (d: Buffer) => console.log(prefix(d)));
    c.stderr!.on('data', (d: Buffer) => console.error(prefix(d)));
    c.on('exit', (code) => { if (child === c && code) console.error(`[server] stopped (exit ${code}); fix the error and save to restart`); });
    child = c;
  };
  const stop = () => new Promise<void>((resolve) => {
    const c = child;
    child = null;
    if (!c || c.exitCode !== null) return resolve();
    c.once('exit', () => resolve());
    c.kill();
  });
  process.once('exit', () => child?.kill());
  for (const sig of ['SIGINT', 'SIGTERM'] as const) process.once(sig, () => { child?.kill(); process.exit(0); });
  start();
  return { port, restart: async () => { await stop(); start(); } };
}
