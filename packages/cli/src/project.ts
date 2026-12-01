/**
 * Projeto em disco (RFC-001 §2): `vibe.config.ts` + descoberta por sufixo em
 * `src/`. Cenas, componentes, eventos, saves e resources são registrados sem
 * lista manual; systems, listeners e prefabs só existem se uma cena importar.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { basename, join, relative, resolve } from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { World, SHADER_PRESETS, isShaderDef, assetIdOf, assetKindOf, sheetFrameCount, sheetMetaProblem, type AssetKind, type SpriteSheetMeta, type ComponentDef, type InputDef, type PhysicsStep, type SceneDef, type VibeConfig, type SaveStore, type GridMap, type ShaderDef } from '@vibe-engine/core';
import { CliError } from './registry.ts';
import { withSource } from './source.ts';

export const CONFIG_FILE = 'vibe.config.ts';

interface Found<T> { id: string; file: string; def: T }

export interface AssetEntry {
  id: string;
  kind: AssetKind;
  file: string;
  bytes: number;
  /** sha256 do conteúdo, 12 primeiros hex (o build usa para o nome com hash). */
  hash: string;
  /** Imagens: dimensões lidas do arquivo. */
  width?: number;
  height?: number;
  /** Folha de sprites (`.meta.json` ao lado): quantos frames e quais animações. */
  frames?: number;
  animations?: string[];
  /** Skin 9-slice de UI (`slice` no `.meta.json`). */
  slice?: number | [number, number, number, number];
}

export interface Project {
  root: string;
  config: VibeConfig;
  input: { file: string; def: InputDef } | null;
  scenes: Found<SceneDef>[];
  components: Found<ComponentDef<any>>[];
  events: Found<{ id: string }>[];
  saves: Found<{ id: string }>[];
  resources: Found<{ id: string }>[];
  maps: Found<GridMap>[];
  /** Tipos de sala do multiplayer (`*.room.ts`, `defineRoom`). */
  rooms: Found<{ id: string; scene: string; maxPlayers: number }>[];
  /** Shaders do projeto (`*.shader.ts`, `defineShader`). Os presets da engine ficam em `SHADER_PRESETS`. */
  shaders: Found<ShaderDef>[];
  assets: AssetEntry[];
}

/** Sufixos descobertos automaticamente. */
const AUTO = ['scene', 'component', 'events', 'save', 'resource', 'map', 'room', 'shader'] as const;

export const PROJECT_ERRORS: Record<string, string> = {
  'config-not-found': `there is no ${CONFIG_FILE} in the current directory`,
  'config-invalid': `${CONFIG_FILE} failed to load, has no default export or is invalid`,
  'module-failed': 'a discovered file (*.scene.ts, *.component.ts...) threw while loading',
  'scene-invalid': 'a *.scene.ts does not `export default defineScene(...)`',
  'duplicate-id': 'two files define the same scene, component, event, save, resource, shader or asset id (or a shader reuses a preset id)',
  'asset-invalid': 'a file under assets/ has a bad name or is not a valid PNG/JPEG/WebP/GLB/glTF',
};

/** Só o `vibe.config.ts`, sem a descoberta de `src/`. */
export async function loadConfig(root: string): Promise<VibeConfig> {
  const configPath = join(root, CONFIG_FILE);
  if (!existsSync(configPath)) throw new CliError('config-not-found', `no ${CONFIG_FILE} in ${root}`, { expected: `a ${CONFIG_FILE} with export default defineConfig({ dimension, ... })`, hint: 'run the command from the project root' });
  const config = (await importOrFail(configPath, root, 'config-invalid')).default as VibeConfig | undefined;
  if (!config || typeof config !== 'object' || !('dimension' in config)) throw new CliError('config-invalid', `${CONFIG_FILE} must export default defineConfig({...})`, { expected: "export default defineConfig({ dimension: '2d' | '3d', ... })", source: CONFIG_FILE });
  return config;
}

export async function loadProject(root: string): Promise<Project> {
  const config = await loadConfig(root);

  let input: Project['input'] = null;
  if (config.input) {
    const file = resolve(root, config.input);
    if (!existsSync(file)) throw new CliError('config-invalid', `input file '${config.input}' does not exist`, { source: CONFIG_FILE, expected: 'a path relative to vibe.config.ts' });
    const def = (await importOrFail(file, root, 'module-failed')).default as InputDef | undefined;
    if (!def?.actions) throw new CliError('config-invalid', `'${config.input}' must export default defineInput({...})`, { source: relative(root, file) });
    input = { file: relative(root, file), def };
  }

  const project: Project = { root, config, input, scenes: [], components: [], events: [], saves: [], resources: [], maps: [], rooms: [], shaders: [], assets: scanAssets(root) };
  const files = existsSync(join(root, 'src')) ? walk(join(root, 'src')) : [];
  for (const file of files) {
    const kind = AUTO.find((k) => file.endsWith(`.${k}.ts`));
    if (!kind) continue;
    const rel = relative(root, file);
    const mod = await importOrFail(file, root, 'module-failed');
    if (kind === 'scene') {
      const def = mod.default as SceneDef | undefined;
      if (!def || !Array.isArray(def.systems) || !('setup' in def)) throw new CliError('scene-invalid', `${rel} must export default defineScene({...})`, { source: rel, expected: 'export default defineScene({ systems, listeners, setup })' });
      add(project.scenes, { id: basename(file, '.scene.ts'), file: rel, def }, 'scene');
      continue;
    }
    if (kind === 'room') {
      const def = mod.default as { id?: string; scene?: string; maxPlayers?: number; resolveRules?: unknown } | undefined;
      if (!def || typeof def.resolveRules !== 'function' || typeof def.scene !== 'string') throw new CliError('module-failed', `${rel} must export default defineRoom(...)`, { source: rel, expected: "export default defineRoom('arena', { scene, maxPlayers, rules })" });
      if (!project.scenes.some((s) => s.id === def.scene) && !files.some((f) => f.endsWith(`/${def.scene}.scene.ts`))) throw new CliError('scene-invalid', `${rel}: room '${def.id}' uses scene '${def.scene}', which does not exist`, { source: rel, hint: `add src/${def.scene}.scene.ts or fix the scene id` });
      add(project.rooms, { id: def.id!, file: rel, def: def as { id: string; scene: string; maxPlayers: number } }, 'room');
      continue;
    }
    if (kind === 'map') {
      const def = mod.default as GridMap | undefined;
      if (!def || typeof def.toString !== 'function' || typeof def.width !== 'number') throw new CliError('module-failed', `${rel} must export default defineMap(...)`, { source: rel, expected: "export default defineMap('id', { legend, rows })" });
      add(project.maps, { id: def.id, file: rel, def }, 'map');
      continue;
    }
    if (kind === 'shader') {
      for (const value of new Set(Object.values(mod))) {
        if (!isShaderDef(value)) continue;
        if (SHADER_PRESETS[value.id]) throw new CliError('duplicate-id', `${rel}: shader id '${value.id}' is an engine preset`, { source: rel, hint: `rename it; presets: ${Object.keys(SHADER_PRESETS).join(', ')}` });
        add(project.shaders, { id: value.id, file: rel, def: value }, 'shader');
      }
      continue;
    }
    for (const value of new Set(Object.values(mod))) {
      if (!value || typeof (value as { id?: unknown }).id !== 'string') continue;
      if (kind === 'component') {
        if (typeof value === 'function' && 'fields' in value) add(project.components, { id: (value as ComponentDef<any>).id, file: rel, def: value as ComponentDef<any> }, 'component');
      } else {
        const list = kind === 'events' ? project.events : kind === 'save' ? project.saves : project.resources;
        add(list, { id: (value as { id: string }).id, file: rel, def: value as { id: string } }, kind);
      }
    }
  }
  return project;
}

/** Versão do jogo para a rede: hash do config e de `src/` (cliente e servidor do mesmo código batem; código diferente é recusado). */
export function projectVersion(root: string): string {
  const h = createHash('sha256');
  h.update(readFileSync(join(root, CONFIG_FILE)));
  for (const f of existsSync(join(root, 'src')) ? walk(join(root, 'src')) : []) h.update(relative(root, f)).update(readFileSync(f));
  return h.digest('hex').slice(0, 12);
}

/** Monta o World do projeto: tickRate, input, cenas e o adapter de física da dimensão. */
export async function createWorld(project: Project, seed: number, opts: { saves?: SaveStore } = {}): Promise<World> {
  const { config, root } = project;
  const assets = Object.fromEntries(project.assets.map((a) => [a.id, a.kind]));
  const world = new World({ seed, assets, ...(opts.saves ? { saves: opts.saves } : {}), tickRate: config.tickRate ?? 60, ...(project.input ? { input: project.input.def } : {}), scenes: Object.fromEntries(project.scenes.map((s) => [s.id, s.def])) });
  if (config.physics !== false) world.setPhysics(await physicsFor(config, root));
  return world;
}

async function physicsFor(config: VibeConfig, root: string): Promise<PhysicsStep> {
  const pkg = config.dimension === '3d' ? '@vibe-engine/3d' : '@vibe-engine/2d';
  let entry: string;
  try {
    entry = createRequire(join(root, CONFIG_FILE)).resolve(pkg);
  } catch {
    throw new CliError('config-invalid', `dimension '${config.dimension}' with physics needs ${pkg} in the project`, { source: CONFIG_FILE, hint: `add ${pkg} to package.json, or set physics: false` });
  }
  const mod = await import(pathToFileURL(entry).href);
  const opts = config.physics || {};
  const g = opts.gravity;
  if (config.dimension === '3d') return mod.createPhysics3D(g ? { gravity: { x: g[0], y: g[1], z: g[2] ?? 0 } } : {});
  return mod.createPhysics2D({
    ...(g ? { gravity: { x: g[0], y: g[1] } } : {}),
    ...(opts.pixelsPerMeter ? { pixelsPerMeter: opts.pixelsPerMeter } : {}),
  });
}

function add<T>(list: Found<T>[], item: Found<T>, kind: string) {
  const other = list.find((x) => x.id === item.id);
  if (!other) return void list.push(item);
  if (other.def === item.def) return; // reexport do mesmo objeto
  throw new CliError('duplicate-id', `${kind} id '${item.id}' is defined in two files`, { detail: { kind, id: item.id, files: [other.file, item.file] }, source: item.file, hint: 'rename one of them; ids are global in the project' });
}

/** Arquivos `.ts` em ordem alfabética (ordem de import determinística). */
export function walk(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    if (entry.name.startsWith('.') || entry.name === 'node_modules') continue;
    const path = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(path));
    else if (entry.name.endsWith('.ts') && !entry.name.endsWith('.test.ts')) out.push(path);
  }
  return out;
}

async function importOrFail(file: string, root: string, code: string): Promise<Record<string, unknown>> {
  try {
    return await import(pathToFileURL(file).href);
  } catch (err) {
    const e = err as Error;
    throw new CliError(code, `${relative(root, file)} failed to load: ${e.message}`, { source: relative(root, file), ...withSource(e, root) });
  }
}

/**
 * Para testes do jogo: carrega o projeto, monta o World e abre a cena
 * (padrão: `startScene`), igual ao `vibe run`.
 */
export async function openScene(root: string, opts: { scene?: string; seed?: number; saves?: SaveStore } = {}): Promise<World> {
  const project = await loadProject(root);
  const world = await createWorld(project, opts.seed ?? 1, opts.saves ? { saves: opts.saves } : {});
  const scene = opts.scene ?? project.config.startScene ?? project.scenes[0]?.id;
  if (!scene) throw new CliError('scene-not-found', 'the project has no scenes', { hint: 'add a src/<id>.scene.ts' });
  await world.start(scene);
  return world;
}

/** Catálogo de `assets/`: id = caminho sem extensão, formato conferido pela assinatura do arquivo. */
export function scanAssets(root: string): AssetEntry[] {
  const dir = join(root, 'assets');
  if (!existsSync(dir)) return [];
  const out: AssetEntry[] = [];
  const files = (d: string): string[] => readdirSync(d, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))
    .flatMap((e) => (e.name.startsWith('.') ? [] : e.isDirectory() ? files(join(d, e.name)) : [join(d, e.name)]));
  for (const path of files(dir)) {
    const rel = relative(dir, path);
    const kind = assetKindOf(rel);
    if (!kind) continue;
    const file = relative(root, path);
    let id: string;
    try {
      id = assetIdOf(rel);
    } catch (err) {
      throw new CliError('asset-invalid', (err as Error).message, { source: file, hint: 'rename the file' });
    }
    const data = readFileSync(path);
    const problem = formatProblem(kind, rel, data);
    if (problem) throw new CliError('asset-invalid', `${file}: ${problem}`, { source: file, expected: `a valid ${rel.split('.').pop()} file` });
    const other = out.find((a) => a.id === id);
    if (other) throw new CliError('duplicate-id', `asset id '${id}' comes from two files`, { detail: { kind: 'asset', id, files: [other.file, file] }, source: file, hint: 'keep one of them; the id ignores the extension' });
    const entry: AssetEntry = { id, kind, file, bytes: data.length, hash: createHash('sha256').update(data).digest('hex').slice(0, 12), ...imageSize(rel, data) };
    const metaPath = path.replace(/\.[^.]+$/, '.meta.json');
    if (kind === 'image' && existsSync(metaPath)) {
      const metaFile = relative(root, metaPath);
      let meta: SpriteSheetMeta;
      try { meta = JSON.parse(readFileSync(metaPath, 'utf8')); } catch (err) { throw new CliError('asset-invalid', `${metaFile}: invalid JSON: ${(err as Error).message}`, { source: metaFile }); }
      const problem = entry.width ? sheetMetaProblem(meta, entry.width, entry.height!) : null;
      if (problem) throw new CliError('asset-invalid', `${metaFile}: ${problem}`, { source: metaFile, expected: '{ "frame": { "width", "height", "spacing"?, "margin"? }, "animations"?: { name: { "frames", "fps"?, "loop"? } } }' });
      if (entry.width && meta.frame) entry.frames = sheetFrameCount(meta, entry.width, entry.height!);
      if (meta.slice !== undefined) entry.slice = meta.slice;
      if (meta.frame) entry.animations = Object.keys(meta.animations ?? {});
    }
    out.push(entry);
  }
  return out;
}

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

/** Confere a assinatura dos formatos que a engine carrega; outros tipos passam. */
function formatProblem(kind: AssetKind, rel: string, data: Buffer): string | null {
  const ext = rel.split('.').pop()!.toLowerCase();
  if (ext === 'png' && !data.subarray(0, 8).equals(PNG)) return 'not a PNG (bad signature)';
  if ((ext === 'jpg' || ext === 'jpeg') && !(data[0] === 0xff && data[1] === 0xd8)) return 'not a JPEG (bad signature)';
  if (ext === 'webp' && !(data.toString('ascii', 0, 4) === 'RIFF' && data.toString('ascii', 8, 12) === 'WEBP')) return 'not a WebP (bad signature)';
  if (ext === 'woff2' && data.toString('ascii', 0, 4) !== 'wOF2') return "not a WOFF2 font (missing 'wOF2' magic)";
  if (ext === 'ttf' && !(data.length >= 4 && data.readUInt32BE(0) === 0x00010000 || ['true', 'OTTO'].includes(data.toString('ascii', 0, 4)))) return 'not a TrueType/OpenType font (bad signature)';
  if (ext === 'glb') {
    if (data.length < 12 || data.toString('ascii', 0, 4) !== 'glTF') return "not a GLB (missing 'glTF' magic)";
    if (data.readUInt32LE(4) !== 2) return `GLB version ${data.readUInt32LE(4)}, expected 2`;
    if (data.readUInt32LE(8) !== data.length) return `GLB header says ${data.readUInt32LE(8)} bytes, file has ${data.length} (truncated?)`;
  }
  if (ext === 'gltf' || kind === 'data' && ext === 'json' || kind === 'tilemap') {
    try { JSON.parse(data.toString('utf8')); } catch (err) { return `invalid JSON: ${(err as Error).message}`; }
  }
  return null;
}

function imageSize(rel: string, data: Buffer): { width?: number; height?: number } {
  return rel.toLowerCase().endsWith('.png') ? { width: data.readUInt32BE(16), height: data.readUInt32BE(20) } : {};
}
