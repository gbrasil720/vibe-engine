/** `vibe assets` e `vibe check`. */
import { CliError, defineCommand } from './registry.ts';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { SHADER_PRESETS, shaderProblems, uiThemeAssets } from '@vibe-engine/core';
import { PROJECT_ERRORS, createWorld, loadProject, walk, type AssetEntry } from './project.ts';
import { checkBoundaries } from './boundary.ts';
import { typecheck } from './typecheck.ts';
import { withSource } from './source.ts';

export const assets = defineCommand<{ assets: AssetEntry[] }>({
  name: 'assets',
  capability: 'read',
  summary: 'List the assets under assets/: id (path without extension), kind, file, size, hash, image size',
  flags: { kind: { type: 'string', doc: 'only this kind: image, model, audio, font, data, tilemap' } },
  output: { assets: 'id, kind, file, bytes, hash, width/height for images, frames/animations for sprite sheets (.meta.json)' },
  errors: { ...PROJECT_ERRORS },
  async run({ flags, io }) {
    const p = await loadProject(io.cwd);
    return { assets: flags.kind ? p.assets.filter((a) => a.kind === flags.kind) : p.assets };
  },
  human({ assets }) {
    if (assets.length === 0) return 'no assets (put files under assets/)';
    return assets.map((a) => `${a.id.padEnd(28)} ${a.kind.padEnd(7)} ${String(a.bytes).padStart(7)} B${a.width ? `  ${a.width}x${a.height}` : ''}  ${a.hash}${a.frames ? `  ${a.frames} frames${a.animations?.length ? ` · ${a.animations.join(', ')}` : ''}` : ''}`).join('\n');
  },
});

interface Problem { code: string; message: string; scene?: string; source?: string }

export const check = defineCommand<{ ok: true; scenes: number; assets: number; typecheck: string }>({
  name: 'check',
  capability: 'read',
  summary: 'Load the project and every scene (setup + first tick) and report every problem: TypeScript errors, discovery, assets, ids, setup errors, client/server boundary',
  flags: { types: { type: 'boolean', default: true, doc: 'run the TypeScript typecheck (--no-types skips it)' } },
  output: { ok: 'true when there are no problems', scenes: 'scenes checked', assets: 'assets in the catalog', typecheck: "'ok', or why it did not run (no typescript in the project, --no-types)" },
  errors: { ...PROJECT_ERRORS, 'check-failed': 'one or more problems; detail.problems lists each with code (type-error, scene-failed, boundary-violation, asset-missing, shader-missing, shader-invalid...), scene and source (file:line[:column])' },
  async run({ flags, io }) {
    const types = flags.types ? typecheck(io.cwd) : null; // em paralelo com o resto
    const project = await loadProject(io.cwd); // problema de projeto: um erro só, com o código dele
    const problems: Problem[] = [];
    const shaders = { ...SHADER_PRESETS, ...Object.fromEntries(project.shaders.map((s) => [s.id, s.def])) };
    for (const scene of project.scenes) {
      try {
        const world = await createWorld(project, 1);
        await world.start(scene.id);
        world.step(1);
        // Shaders usados (SpriteShader, PostEffect, MeshShader): id existe, tipo certo, uniforms declarados.
        for (const p of shaderProblems(world, shaders)) problems.push({ code: p.code, message: p.message, scene: scene.id });
      } catch (err) {
        const e = err as Error;
        problems.push({ code: e instanceof CliError ? e.code : 'scene-failed', message: e.message, scene: scene.id, ...withSource(e, io.cwd) });
      }
    }
    for (const ref of uiThemeAssets(project.config.ui ?? {})) {
      const asset = project.assets.find((a) => a.id === ref.id);
      if (ref.kind === 'font') {
        // Sem asset com esse id, o valor é uma família CSS; com cara de caminho, é um asset que falta.
        if (asset ? asset.kind !== 'font' : /^[a-z0-9_.-]+(\/[a-z0-9_.-]+)+$/.test(ref.id)) problems.push({ code: 'asset-missing', message: `${ref.path}: '${ref.id}' is not a font in assets/ (expected assets/${ref.id}.woff2 or .ttf)`, source: 'vibe.config.ts' });
      } else if (!asset || asset.kind !== 'image' || asset.slice === undefined) {
        problems.push({ code: 'asset-missing', message: `${ref.path}: '${ref.id}' must be an image in assets/ with a ${ref.id}.meta.json that has "slice" (9-slice borders)`, source: 'vibe.config.ts' });
      }
    }
    const src = join(io.cwd, 'src');
    for (const b of existsSync(src) ? checkBoundaries(io.cwd, walk(src)) : []) {
      problems.push({ code: 'boundary-violation', message: `${b.file}:${b.line}: ${b.rule} ('${b.target}')`, source: `${b.file}:${b.line}` });
    }
    const tc = types ? await types : { ran: false as const, reason: 'skipped (--no-types)' };
    // Erros de tipo primeiro: muitas vezes explicam a falha de cena logo abaixo.
    if (tc.ran) problems.unshift(...tc.errors.map((e) => ({ code: 'type-error', message: `${e.file}:${e.line}:${e.column}: ${e.code} ${e.message}`, source: `${e.file}:${e.line}:${e.column}` })));
    if (problems.length) {
      throw new CliError('check-failed', `${problems.length} problem${problems.length > 1 ? 's' : ''}`, {
        detail: { problems },
        source: problems[0]!.source ?? '',
        hint: problems.map((p) => (p.scene ? `${p.scene}: ${p.message}` : p.message)).join(' | '),
      });
    }
    return { ok: true, scenes: project.scenes.length, assets: project.assets.length, typecheck: tc.ran ? 'ok' : tc.reason };
  },
  human(o) {
    return `ok · ${o.scenes} scenes · ${o.assets} assets · types ${o.typecheck}`;
  },
});
