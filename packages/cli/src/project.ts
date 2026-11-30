/**
 * Projeto em disco (RFC-001 §2): `vibe.config.ts` + descoberta por sufixo em
 * `src/`. Cenas, componentes, eventos, saves e resources são registrados sem
 * lista manual; systems, listeners e prefabs só existem se uma cena importar.
 */
import { existsSync, readdirSync } from 'node:fs';
import { basename, join, relative, resolve } from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { World, type ComponentDef, type InputDef, type PhysicsStep, type SceneDef, type VibeConfig } from '@vibe-engine/core';
import { CliError } from './registry.ts';
import { withSource } from './source.ts';

export const CONFIG_FILE = 'vibe.config.ts';

interface Found<T> { id: string; file: string; def: T }

export interface Project {
  root: string;
  config: VibeConfig;
  input: { file: string; def: InputDef } | null;
  scenes: Found<SceneDef>[];
  components: Found<ComponentDef<any>>[];
  events: Found<{ id: string }>[];
  saves: Found<{ id: string }>[];
  resources: Found<{ id: string }>[];
}

/** Sufixos descobertos automaticamente. */
const AUTO = ['scene', 'component', 'events', 'save', 'resource'] as const;

export const PROJECT_ERRORS: Record<string, string> = {
  'config-not-found': `there is no ${CONFIG_FILE} in the current directory`,
  'config-invalid': `${CONFIG_FILE} failed to load, has no default export or is invalid`,
  'module-failed': 'a discovered file (*.scene.ts, *.component.ts...) threw while loading',
  'scene-invalid': 'a *.scene.ts does not `export default defineScene(...)`',
  'duplicate-id': 'two files define the same scene, component, event, save or resource id',
};

export async function loadProject(root: string): Promise<Project> {
  const configPath = join(root, CONFIG_FILE);
  if (!existsSync(configPath)) throw new CliError('config-not-found', `no ${CONFIG_FILE} in ${root}`, { expected: `a ${CONFIG_FILE} with export default defineConfig({ dimension, ... })`, hint: 'run the command from the project root' });
  const config = (await importOrFail(configPath, root, 'config-invalid')).default as VibeConfig | undefined;
  if (!config || typeof config !== 'object' || !('dimension' in config)) throw new CliError('config-invalid', `${CONFIG_FILE} must export default defineConfig({...})`, { expected: "export default defineConfig({ dimension: '2d' | '3d', ... })", source: CONFIG_FILE });

  let input: Project['input'] = null;
  if (config.input) {
    const file = resolve(root, config.input);
    if (!existsSync(file)) throw new CliError('config-invalid', `input file '${config.input}' does not exist`, { source: CONFIG_FILE, expected: 'a path relative to vibe.config.ts' });
    const def = (await importOrFail(file, root, 'module-failed')).default as InputDef | undefined;
    if (!def?.actions) throw new CliError('config-invalid', `'${config.input}' must export default defineInput({...})`, { source: relative(root, file) });
    input = { file: relative(root, file), def };
  }

  const project: Project = { root, config, input, scenes: [], components: [], events: [], saves: [], resources: [] };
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

/** Monta o World do projeto: tickRate, input, cenas e o adapter de física da dimensão. */
export async function createWorld(project: Project, seed: number): Promise<World> {
  const { config, root } = project;
  const world = new World({ seed, tickRate: config.tickRate ?? 60, ...(project.input ? { input: project.input.def } : {}), scenes: Object.fromEntries(project.scenes.map((s) => [s.id, s.def])) });
  if (config.physics !== false) world.setPhysics(await physicsFor(config, root));
  return world;
}

async function physicsFor(config: VibeConfig, root: string): Promise<PhysicsStep> {
  if (config.dimension === '3d') throw new CliError('config-invalid', '3D physics is not implemented yet (#23)', { source: CONFIG_FILE, hint: 'set physics: false for now' });
  let entry: string;
  try {
    entry = createRequire(join(root, CONFIG_FILE)).resolve('@vibe-engine/2d');
  } catch {
    throw new CliError('config-invalid', "dimension '2d' with physics needs @vibe-engine/2d in the project", { source: CONFIG_FILE, hint: 'add @vibe-engine/2d to package.json, or set physics: false' });
  }
  const { createPhysics2D } = await import(pathToFileURL(entry).href);
  const opts = config.physics || {};
  return createPhysics2D({
    ...(opts.gravity ? { gravity: { x: opts.gravity[0], y: opts.gravity[1] } } : {}),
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
function walk(dir: string): string[] {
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
export async function openScene(root: string, opts: { scene?: string; seed?: number } = {}): Promise<World> {
  const project = await loadProject(root);
  const world = await createWorld(project, opts.seed ?? 1);
  const scene = opts.scene ?? project.config.startScene ?? project.scenes[0]?.id;
  if (!scene) throw new CliError('scene-not-found', 'the project has no scenes', { hint: 'add a src/<id>.scene.ts' });
  await world.start(scene);
  return world;
}
