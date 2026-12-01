/**
 * Determinismo (#7): a mesma simulação, com a mesma seed e o mesmo roteiro de inputs,
 * roda N vezes no Node e N vezes num Chromium sem janela (Playwright da CLI), e os
 * hashes do estado final têm de ser todos iguais dentro de cada caso.
 *
 *   node scripts/determinism.ts [--runs 3] [--frames 600] [--node-only]
 *
 * Casos: os spikes 2D/3D (Rapier direto, hash FNV-1a do snapshot) e duas cenas de
 * template pelo World da engine (`world.hash()`), com inputs fixos agendados por tick.
 * Sai com 1 se algum caso tiver mais de um hash. Sem Chromium instalado, avisa e
 * compara só o Node (a menos que CI esteja definido: aí falha).
 */
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { readFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { loadProject, openScene, vibePlugin } from '../packages/cli/src/index.ts';

const root = new URL('..', import.meta.url).pathname;
const { values: args } = parseArgs({ options: { runs: { type: 'string', default: '3' }, frames: { type: 'string', default: '600' }, 'node-only': { type: 'boolean', default: false } } });
const RUNS = Number(args.runs);
const FRAMES = Number(args.frames);

type Change = { frame: number; action: string; value: unknown; player: string };
const at = (frame: number, action: string, value: unknown): Change => ({ frame, action, value, player: 'local' });

const SPIKES = ['2d', '3d'];
const TEMPLATES: Array<{ name: string; scene: string; inputs: Change[] }> = [
  {
    name: 'platformer-2d', scene: 'level-1',
    inputs: [at(30, 'move', 1), at(100, 'jump', true), at(115, 'jump', false), at(200, 'jump', true), at(214, 'jump', false),
      at(260, 'aim', [1, 0]), at(260, 'fire', true), at(262, 'fire', false), at(320, 'move', -1), at(380, 'move', 1), at(500, 'move', 0)],
  },
  {
    name: 'arena-3d', scene: 'arena',
    inputs: [at(30, 'move', [0, -1]), at(90, 'jump', true), at(92, 'jump', false), at(150, 'move', [1, 0]), at(260, 'move', [-1, 1]), at(400, 'move', [0, 0])],
  },
];

const results: Array<{ case: string; env: string; hashes: string[] }> = [];
const record = (c: string, env: string, hashes: string[]) => {
  results.push({ case: c, env, hashes });
  console.log(`${c.padEnd(24)} ${env.padEnd(9)} ${hashes.join(' ')}`);
};

// ---- Node ----
for (const s of SPIKES) {
  const { createSim, scriptedInput, hashSnapshot } = await import(pathToFileURL(join(root, `spikes/${s}/src/sim.ts`)).href);
  const hashes: string[] = [];
  for (let r = 0; r < RUNS; r++) {
    const sim = await createSim();
    for (let f = 0; f < FRAMES; f++) sim.step(scriptedInput(f));
    hashes.push(hashSnapshot(sim.snapshot()));
  }
  record(`spike-${s}`, 'node', hashes);
}
for (const t of TEMPLATES) {
  const dir = join(root, 'templates', t.name);
  const hashes: string[] = [];
  for (let r = 0; r < RUNS; r++) {
    const w = await openScene(dir, { scene: t.scene, seed: 1 });
    w.input.schedule(t.inputs as never);
    w.step(FRAMES);
    hashes.push(w.hash());
  }
  record(`${t.name}/${t.scene}`, 'node', hashes);
}

// ---- Chromium (Playwright e Vite que já vêm com a CLI; nada novo instalado) ----
const cliRequire = createRequire(join(root, 'packages/cli/package.json'));
const load = async (id: string) => { const m = await import(pathToFileURL(cliRequire.resolve(id)).href); return m.chromium || m.createServer ? m : m.default; };
let browserVersion = 'n/a';
if (!args['node-only']) {
  const { chromium } = await load('playwright');
  const { createServer } = await load('vite');
  let browser;
  try {
    browser = await chromium.launch();
  } catch (err) {
    if (process.env.CI) throw err;
    console.warn(`Chromium indisponível (pnpm --filter @vibe-engine/cli exec playwright install chromium): ${(err as Error).message.split('\n')[0]}`);
  }
  if (browser) {
    browserVersion = browser.version();
    const serve = async (dir: string, plugins: unknown[], appType: string) => {
      const server = await createServer({ root: dir, configFile: false, plugins, appType, server: { port: 0, host: '127.0.0.1' }, logLevel: 'error' });
      await server.listen();
      return { server, url: `http://127.0.0.1:${(server.httpServer.address() as { port: number }).port}` };
    };
    try {
      for (const s of SPIKES) {
        // appType custom: nada de index.html/main.ts (render) rodando junto; só o sim.ts importado.
        const { server, url } = await serve(join(root, 'spikes', s), [], 'custom');
        try {
          const page = await browser.newPage();
          // Página em branco na origem do Vite: o 404 do appType custom vem com CSP que bloqueia o import.
          await page.route(`${url}/`, (r: any) => r.fulfill({ contentType: 'text/html', body: '<!doctype html>' }));
          await page.goto(`${url}/`);
          const hashes = await page.evaluate(async ({ runs, frames }: { runs: number; frames: number }) => {
            const { createSim, scriptedInput, hashSnapshot } = await import(/* @vite-ignore */ '/src/sim.ts' as string);
            const out: string[] = [];
            for (let r = 0; r < runs; r++) {
              const sim = await createSim();
              for (let f = 0; f < frames; f++) sim.step(scriptedInput(f));
              out.push(hashSnapshot(sim.snapshot()));
            }
            return out;
          }, { runs: RUNS, frames: FRAMES });
          record(`spike-${s}`, 'chromium', hashes);
        } finally { await server.close(); }
      }
      for (const t of TEMPLATES) {
        const dir = join(root, 'templates', t.name);
        const project = await loadProject(dir);
        const { server, url } = await serve(dir, [vibePlugin(dir, project.config)], 'spa');
        try {
          const page = await browser.newPage();
          const hashes: string[] = [];
          for (let r = 0; r < RUNS; r++) { // página nova a cada execução: World novo
            await page.goto(`${url}/?vibe-agent&scene=${t.scene}&seed=1`);
            await page.waitForFunction(() => (globalThis as any).__vibe?.ready === true, null, { timeout: 60_000 });
            hashes.push(await page.evaluate(({ inputs, frames }: { inputs: Change[]; frames: number }) => {
              const v = (globalThis as any).__vibe;
              v.world.input.schedule(inputs);
              v.advance(frames);
              return v.world.hash() as string;
            }, { inputs: t.inputs, frames: FRAMES }));
          }
          record(`${t.name}/${t.scene}`, 'chromium', hashes);
        } finally { await server.close(); }
      }
    } finally { await browser.close(); }
  }
}

// ---- Resumo ----
const rapier = (s: string) => JSON.parse(readFileSync(join(root, `spikes/${s}/package.json`), 'utf8')).dependencies[`@dimforge/rapier${s}-deterministic-compat`];
console.log(`\nambiente: ${process.platform}/${process.arch} · Node ${process.versions.node} · Chromium ${browserVersion} · Rapier ${rapier('2d')} · ${RUNS} execuções × ${FRAMES} ticks`);
let ok = true;
for (const c of new Set(results.map((r) => r.case))) {
  const all = new Set(results.filter((r) => r.case === c).flatMap((r) => r.hashes));
  const envs = results.filter((r) => r.case === c).map((r) => r.env).join('+');
  console.log(`${all.size === 1 ? 'IGUAL    ' : 'DIVERGENTE'} ${c.padEnd(24)} ${envs.padEnd(14)} ${[...all].join(' ')}`);
  if (all.size !== 1) ok = false;
}
process.exit(ok ? 0 : 1);
