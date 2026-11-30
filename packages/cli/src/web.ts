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
    // O servidor do jogo só sobe depois da página: se a porta da página estiver ocupada, nada fica órfão.
    let game: ReturnType<typeof gameServer> | null = null;
    const server = await createServer({ root: io.cwd, configFile: false, plugins: [vibePlugin(io.cwd, project.config, project.config.net ? { onCodeChange: () => { void game?.restart(); } } : {})], server: { port: flags.port as number, strictPort: true, host: flags.host as boolean }, logLevel: 'warn' });
    try {
      await server.listen();
    } catch (err) {
      await server.close();
      if ((err as { code?: string }).code === 'EADDRINUSE' || /in use/i.test((err as Error).message)) throw new CliError('port-in-use', `port ${flags.port} is in use`, { hint: `vibe dev --port ${(flags.port as number) + 1}` });
      throw err;
    }
    if (project.config.net) game = gameServer(io.cwd, project.config.net.port ?? DEFAULT_NET_PORT);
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

/**
 * Servidor do jogo como processo filho (`vibe serve`): reiniciar é a única forma de o Node pegar o código novo.
 * Reinícios entram numa fila e mudanças juntas (vários arquivos no mesmo instante) viram um só: dois
 * reinícios ao mesmo tempo deixavam um servidor velho órfão segurando a porta.
 */
export function gameServer(root: string, port: number, opts: { log?: (line: string) => void; debounceMs?: number } = {}) {
  const bin = fileURLToPath(new URL('./bin.ts', import.meta.url));
  const log = opts.log ?? ((l: string) => console.log(l));
  const children = new Set<ChildProcess>();
  let current: ChildProcess | null = null;
  const prefix = (chunk: Buffer) => String(chunk).trimEnd().split('\n').map((l) => `[server] ${l}`).join('\n');
  const start = () => {
    const c = spawn(process.execPath, [bin, 'serve', '--port', String(port)], { cwd: root, stdio: ['ignore', 'pipe', 'pipe'] });
    children.add(c);
    c.stdout!.on('data', (d: Buffer) => log(prefix(d)));
    c.stderr!.on('data', (d: Buffer) => log(prefix(d)));
    c.on('exit', (code) => { children.delete(c); if (current === c && code) log(`[server] stopped (exit ${code}); fix the error and save to restart`); });
    current = c;
  };
  /** Para todos os filhos (inclusive algum que ainda esteja subindo) e espera a porta ficar livre. */
  const stopAll = () => Promise.all([...children].map((c) => new Promise<void>((resolve) => {
    if (c.exitCode !== null || c.signalCode !== null) return resolve();
    c.once('exit', () => resolve());
    c.kill();
  })));
  let queue = Promise.resolve();
  let timer: ReturnType<typeof setTimeout> | null = null;
  const waiting: Array<() => void> = [];
  const kill = () => { for (const c of children) c.kill(); };
  process.once('exit', kill);
  for (const sig of ['SIGINT', 'SIGTERM'] as const) process.once(sig, () => { kill(); process.exit(0); });
  start();
  return {
    port,
    restart(): Promise<void> {
      return new Promise((resolve) => {
        waiting.push(resolve); // pedidos juntos pelo intervalo esperam o mesmo reinício
        if (timer) clearTimeout(timer);
        timer = setTimeout(() => {
          timer = null;
          const done = waiting.splice(0);
          queue = queue.then(async () => { current = null; await stopAll(); start(); }).then(() => { for (const r of done) r(); });
        }, opts.debounceMs ?? 120);
      });
    },
    async close() { if (timer) clearTimeout(timer); await queue; current = null; await stopAll(); },
    get running() { return [...children].filter((c) => c.exitCode === null).length; },
  };
}
