/** `vibe create <nome>`: projeto novo a partir de um template, pronto para `pnpm install && pnpm dev` (#26). */
import { cpSync, existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CliError, defineCommand } from './registry.ts';

// Instalada do npm, a CLI traz os templates dentro do pacote e o jogo depende da mesma versão publicada.
// No checkout da engine, usa `templates/` e liga os pacotes por `link:` (mudanças na engine valem na hora).
export const PKG = fileURLToPath(new URL('../', import.meta.url));
const ENGINE = fileURLToPath(new URL('../../../', import.meta.url));
const PUBLISHED = !import.meta.url.endsWith('.ts'); // rodando o dist/ (npm) e não o src/ do checkout
export const TEMPLATES = PUBLISHED ? join(PKG, 'templates') : join(ENGINE, 'templates');
export const VERSION = (JSON.parse(readFileSync(join(PKG, 'package.json'), 'utf8')) as { version: string }).version;
const SKIP = new Set(['node_modules', 'dist', '.vite']);
const NAME = /^[a-z0-9]+(-[a-z0-9]+)*$/;

// Bloco da engine no AGENTS.md (#67): fonte canônica em templates/agents/AGENTS.engine.md.
// Nos templates do repositório ele fica sem versão; `vibe create` e `vibe agents update` carimbam a versão instalada no marcador.
const BEGIN = '<!-- vibe-engine:begin';
const END = '<!-- vibe-engine:end -->';

export function engineBlock(version?: string): string {
  const block = readFileSync(join(TEMPLATES, 'agents', 'AGENTS.engine.md'), 'utf8').trim();
  return version ? block.replace(BEGIN, `${BEGIN} v${version}`) : block;
}

/** Troca só o trecho entre `vibe-engine:begin` e `vibe-engine:end` (marcadores inclusos); `undefined` se faltar marcador. */
export function replaceBlock(doc: string, block: string): string | undefined {
  const start = doc.indexOf(BEGIN);
  const end = doc.indexOf(END);
  if (start < 0 || end < start) return undefined;
  return doc.slice(0, start) + block + doc.slice(end + END.length);
}

export function templateNames(): string[] {
  return readdirSync(TEMPLATES, { withFileTypes: true }).filter((e) => e.isDirectory() && existsSync(join(TEMPLATES, e.name, 'vibe.config.ts'))).map((e) => e.name).sort();
}

export const create = defineCommand<{ dir: string; template: string; files: number; next: string[] }>({
  name: 'create',
  summary: 'Create a new game from a template (2D platformer or 3D arena), ready for pnpm install && pnpm dev',
  positionals: [{ name: 'name', doc: 'folder and project name, kebab-case' }],
  flags: { template: { type: 'string', default: 'platformer-2d', doc: 'template: platformer-2d | arena-3d | shooter-2d-pvp' } },
  output: { dir: 'created folder', template: 'template used', files: 'files copied', next: 'commands to run next' },
  errors: { 'name-invalid': 'missing or not kebab-case name', 'template-not-found': 'no template with that name', 'dir-exists': 'the folder already exists and is not empty' },
  async run({ flags, positionals, io }) {
    const name = positionals[0];
    if (!name || !NAME.test(name)) throw new CliError('name-invalid', name ? `'${name}' is not kebab-case` : 'missing project name', { expected: 'vibe create my-game', hint: 'lowercase letters, digits and dashes' });
    const template = flags.template as string;
    const names = templateNames();
    if (!names.includes(template)) throw new CliError('template-not-found', `no template '${template}'`, { expected: names.join(' | ') });
    const dir = resolve(io.cwd, name);
    if (existsSync(dir) && readdirSync(dir).length) throw new CliError('dir-exists', `${relative(io.cwd, dir)}/ already exists and is not empty`, { hint: 'pick another name or remove the folder' });

    cpSync(join(TEMPLATES, template), dir, { recursive: true, filter: (src) => !SKIP.has(src.split(/[\\/]/).pop()!) });
    const files = readdirSync(dir, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).length;
    const pkgPath = join(dir, 'package.json');
    const pkg = JSON.parse(readFileSync(pkgPath, 'utf8'));
    pkg.name = name;
    for (const field of ['dependencies', 'devDependencies']) {
      for (const [dep, spec] of Object.entries<string>(pkg[field] ?? {})) {
        if (spec.startsWith('workspace:') && dep.startsWith('@vibe-engine/')) pkg[field][dep] = PUBLISHED ? `^${VERSION}` : `link:${join(ENGINE, 'packages', dep.slice('@vibe-engine/'.length))}`;
      }
    }
    writeFileSync(pkgPath, `${JSON.stringify(pkg, null, 2)}\n`);
    // O pnpm 10+ segura pacotes recém-publicados (minimumReleaseAge): sem isto, um jogo criado logo depois de uma versão nova da engine não instala.
    if (PUBLISHED) writeFileSync(join(dir, 'pnpm-workspace.yaml'), '# Versões novas da engine (@vibe-engine/*) entram na hora; o resto segue a política do pnpm.\nminimumReleaseAgeExclude:\n  - "@vibe-engine/*"\n');
    const agentsPath = join(dir, 'AGENTS.md');
    const agents = existsSync(agentsPath) ? replaceBlock(readFileSync(agentsPath, 'utf8'), engineBlock(VERSION)) : undefined;
    if (agents) writeFileSync(agentsPath, agents);
    const configPath = join(dir, 'vibe.config.ts');
    writeFileSync(configPath, readFileSync(configPath, 'utf8').replace(/name: '[^']*'/, `name: '${name}'`));
    return { dir: relative(io.cwd, dir) || '.', template, files, next: [`cd ${relative(io.cwd, dir)}`, 'pnpm install', 'pnpm dev'] };
  },
  human: (o) => `created ${o.dir}/ from ${o.template}\n\n${o.next.map((c) => `  ${c}`).join('\n')}\n\nthen: pnpm test · pnpm vibe run --headless · pnpm build`,
});
