/**
 * `vibe screenshot` (#38): abre o jogo num Chromium sem janela (Playwright), em
 * modo agente (`?vibe-agent`: sem relógio, sem rede, saves em memória), avança
 * exatamente N ticks com os inputs dados e grava o PNG do tick N. Com `--compare`,
 * compara pixel a pixel com uma imagem de referência dentro de uma tolerância.
 *
 * O PNG complementa o estado: o hash devolvido é o do World no browser, igual ao
 * do `vibe run` com a mesma cena, seed e inputs.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, relative, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { randomUUID } from 'node:crypto';
import { CliError, defineCommand } from './registry.ts';
import { PROJECT_ERRORS, loadProject } from './project.ts';
import { vibePlugin } from './vite-plugin.ts';
import { readInputs } from './run.ts';
import { runsDir, writeRun } from './artifacts.ts';

export interface ScreenshotOutput {
  runId: string;
  scene: string;
  seed: number;
  frame: number;
  hash: string;
  file: string;
  width: number;
  height: number;
  compare: { baseline: string; ratio: number; tolerance: number; passed: boolean; updated: boolean } | null;
  consoleErrors: string[];
}

const INSTALL = 'pnpm add -D playwright && pnpm exec playwright install chromium';

export const screenshot = defineCommand<ScreenshotOutput>({
  name: 'screenshot',
  capability: 'run',
  summary: 'Render the game in a headless Chromium (Playwright), advance exactly N ticks and save the PNG of that tick; --compare checks it against a reference image',
  flags: {
    scene: { type: 'string', doc: 'scene id (default: startScene)' },
    seed: { type: 'number', default: 1, doc: 'session seed' },
    frames: { type: 'number', default: 0, doc: 'ticks to advance before the capture' },
    inputs: { type: 'string', doc: 'JSON file with [{ frame, action, value, player? }] (world.input.recorded() format)' },
    out: { type: 'string', writes: true, doc: 'PNG path (default: .vibe/runs/<runId>/frame-<N>.png)' },
    compare: { type: 'string', writes: true, doc: 'reference PNG; fails with screenshot-mismatch when more than --tolerance of the pixels differ' },
    tolerance: { type: 'number', default: 0.001, doc: 'fraction of pixels allowed to differ (0.001 = 0.1%)' },
    threshold: { type: 'number', default: 24, doc: 'per-channel difference (0-255) below which a pixel counts as equal' },
    update: { type: 'boolean', default: false, doc: 'write the capture as the --compare reference (creates or replaces it)' },
  },
  output: {
    runId: 'run id (.vibe/runs/<runId>/ has run.json and the PNG)',
    scene: 'scene', seed: 'seed', frame: 'tick captured',
    hash: 'state hash in the browser (same as vibe run with the same scene, seed, frames and inputs)',
    file: 'PNG written', width: 'pixels', height: 'pixels',
    compare: 'null, or { baseline, ratio (fraction of different pixels), tolerance, passed, updated }',
    consoleErrors: 'errors the page printed (console.error and uncaught)',
  },
  errors: {
    ...PROJECT_ERRORS,
    'screenshot-unavailable': `Playwright or its Chromium is not installed (${INSTALL})`,
    'screenshot-failed': 'the game did not start in the browser (error in detail)',
    'screenshot-mismatch': 'the capture differs from --compare more than --tolerance; detail has the ratio and a diff PNG (different pixels in red)',
    'baseline-missing': 'the --compare file does not exist (use --update to create it)',
    'inputs-invalid': 'the inputs file is missing, is not JSON or has an invalid change',
  },

  async run({ flags, io }) {
    const frames = flags.frames as number;
    const seed = flags.seed as number;
    if (!Number.isInteger(frames) || frames < 0) throw new CliError('usage', `--frames must be a non-negative integer, got ${frames}`);
    if (!Number.isInteger(seed)) throw new CliError('usage', `--seed must be an integer, got ${seed}`);
    const project = await loadProject(io.cwd);
    const scene = (flags.scene as string | undefined) ?? project.config.startScene ?? project.scenes[0]?.id ?? '';
    if (!project.scenes.some((s) => s.id === scene)) throw new CliError('scene-not-found', `scene '${scene}' does not exist`, { detail: { scenes: project.scenes.map((s) => s.id) } });
    const changes = flags.inputs ? readInputs(resolve(io.cwd, flags.inputs as string), io.cwd) : [];
    const baseline = flags.compare ? resolve(io.cwd, flags.compare as string) : null;
    if (baseline && !existsSync(baseline) && !flags.update) throw new CliError('baseline-missing', `reference '${flags.compare}' does not exist`, { hint: 'run once with --update to create it, look at it, then commit it' });

    const { chromium } = await loadPlaywright(io.cwd);
    const { createServer } = await import('vite');
    const server = await createServer({ root: io.cwd, configFile: false, plugins: [vibePlugin(io.cwd, project.config)], server: { port: 0, host: '127.0.0.1' }, logLevel: 'error' });
    const width = project.config.render?.width ?? 960;
    const height = project.config.render?.height ?? 540;
    let browser: Awaited<ReturnType<typeof chromium.launch>> | null = null;
    try {
      await server.listen();
      const port = (server.httpServer?.address() as { port: number }).port;
      try {
        browser = await chromium.launch();
      } catch (err) {
        throw new CliError('screenshot-unavailable', `cannot start Chromium: ${(err as Error).message.split('\n')[0]}`, { hint: 'pnpm exec playwright install chromium' });
      }
      const page = await browser.newPage({ viewport: { width, height } });
      const consoleErrors: string[] = [];
      page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(m.text()); });
      page.on('pageerror', (e) => consoleErrors.push(e.message));
      await page.goto(`http://127.0.0.1:${port}/?vibe-agent&scene=${encodeURIComponent(scene)}&seed=${seed}`);
      try {
        await page.waitForFunction(() => (globalThis as any).__vibe?.ready === true, null, { timeout: 60_000 });
      } catch {
        throw new CliError('screenshot-failed', `the game did not start in the browser${consoleErrors.length ? `: ${consoleErrors[0]}` : ''}`, { detail: { consoleErrors } });
      }
      const state = await page.evaluate(async ({ changes, frames }) => {
        const v = (globalThis as any).__vibe;
        v.world.input.schedule(changes);
        v.advance(frames);
        await v.settle(); // shaders compilados e o frame na tela
        return { frame: v.world.frame as number, hash: v.world.hash() as string };
      }, { changes, frames });
      const png = await page.locator('#game').screenshot({ animations: 'disabled' }); // transições e entradas da UI no estado final: mesma imagem toda vez

      const runId = `r_${randomUUID().slice(0, 8)}`;
      const dir = join(runsDir(io.cwd), runId);
      const name = `frame-${state.frame}.png`;
      const file = flags.out ? resolve(io.cwd, flags.out as string) : join(dir, name);
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(file, png);
      const blobs: Record<string, Uint8Array> = { [name]: png };

      let compare: ScreenshotOutput['compare'] = null;
      if (baseline) {
        const tolerance = flags.tolerance as number;
        if (!existsSync(baseline) || flags.update) {
          mkdirSync(dirname(baseline), { recursive: true });
          writeFileSync(baseline, png);
          compare = { baseline: relative(io.cwd, baseline), ratio: 0, tolerance, passed: true, updated: true };
        } else {
          const diff = await page.evaluate(pixelDiff, { a: readFileSync(baseline).toString('base64'), b: Buffer.from(png).toString('base64'), threshold: flags.threshold as number });
          compare = { baseline: relative(io.cwd, baseline), ratio: diff.ratio, tolerance, passed: diff.ratio <= tolerance, updated: false };
          if (!compare.passed) blobs['diff.png'] = Buffer.from(diff.png, 'base64');
        }
      }
      writeRun(io.cwd, { runId, kind: 'screenshot', project: project.config.name ?? '', scene, seed, frames: state.frame, hash: state.hash, status: compare && !compare.passed ? 'failed' : 'passed' }, { inputs: changes, blobs });
      const out: ScreenshotOutput = { runId, scene, seed, frame: state.frame, hash: state.hash, file: relative(io.cwd, file), width, height, compare, consoleErrors };
      if (compare && !compare.passed) {
        throw new CliError('screenshot-mismatch', `${(compare.ratio * 100).toFixed(2)}% of the pixels differ from ${compare.baseline} (tolerance ${(compare.tolerance * 100).toFixed(2)}%)`, {
          detail: { ...out, diff: `.vibe/runs/${runId}/diff.png` },
          hint: `look at .vibe/runs/${runId}/diff.png (different pixels in red); if the change is intended, run again with --update`,
        });
      }
      return out;
    } finally {
      await browser?.close();
      await server.close();
    }
  },

  human: (o) => `${o.file} · ${o.scene} tick ${o.frame} · seed ${o.seed} · hash ${o.hash} · ${o.width}×${o.height}${o.compare ? `\ncompare ${o.compare.baseline}: ${o.compare.updated ? 'reference written' : `${(o.compare.ratio * 100).toFixed(3)}% different (ok)`}` : ''}${o.consoleErrors.length ? `\nconsole errors: ${o.consoleErrors.join(' | ')}` : ''}`,
});

async function loadPlaywright(root: string): Promise<typeof import('playwright')> {
  // Primeiro o do projeto, depois o que veio com a CLI (no monorepo, devDependency).
  for (const from of [join(root, 'package.json'), import.meta.url]) {
    try {
      const mod = await import(pathToFileURL(createRequire(from).resolve('playwright')).href);
      return mod.chromium ? mod : mod.default; // CommonJS: as exportações vêm em default
    } catch { /* tenta o próximo */ }
  }
  throw new CliError('screenshot-unavailable', 'Playwright is not installed in this project', { hint: INSTALL });
}

/** Roda na página: compara dois PNGs (base64) e devolve a fração de pixels diferentes e um PNG com eles em vermelho. */
async function pixelDiff({ a, b, threshold }: { a: string; b: string; threshold: number }) {
  const load = async (data: string) => createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob());
  const [ia, ib] = await Promise.all([load(a), load(b)]);
  const w = Math.max(ia.width, ib.width);
  const h = Math.max(ia.height, ib.height);
  const pixels = (img: ImageBitmap) => {
    const c = new OffscreenCanvas(w, h);
    const ctx = c.getContext('2d')!;
    ctx.drawImage(img, 0, 0);
    return ctx.getImageData(0, 0, w, h).data;
  };
  const pa = pixels(ia);
  const pb = pixels(ib);
  const out = new OffscreenCanvas(w, h);
  const octx = out.getContext('2d')!;
  const img = octx.createImageData(w, h);
  let differ = 0;
  for (let i = 0; i < pa.length; i += 4) {
    const d = Math.max(Math.abs(pa[i]! - pb[i]!), Math.abs(pa[i + 1]! - pb[i + 1]!), Math.abs(pa[i + 2]! - pb[i + 2]!), Math.abs(pa[i + 3]! - pb[i + 3]!));
    const gray = (pb[i]! + pb[i + 1]! + pb[i + 2]!) / 3;
    if (d > threshold) {
      differ++;
      img.data.set([255, 0, 0, 255], i);
    } else img.data.set([gray, gray, gray, 80], i);
  }
  octx.putImageData(img, 0, 0);
  const blob = await out.convertToBlob({ type: 'image/png' });
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return { ratio: differ / (w * h), png: btoa(bin) };
}
