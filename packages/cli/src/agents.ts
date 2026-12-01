/** `vibe agents update` / `vibe agents check`: o bloco da engine no AGENTS.md do projeto acompanha a versão instalada (#67). */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { CliError, defineCommand } from './registry.ts';
import { VERSION, engineBlock, replaceBlock } from './create.ts';

const ERRORS = {
  'agents-missing': 'the project has no AGENTS.md',
  'agents-markers-missing': 'AGENTS.md has no <!-- vibe-engine:begin --> ... <!-- vibe-engine:end --> block',
};

/** O AGENTS.md atual e o que ele deveria ser com o bloco da versão instalada. */
function load(cwd: string): { file: string; doc: string; next: string } {
  const file = join(cwd, 'AGENTS.md');
  if (!existsSync(file)) throw new CliError('agents-missing', 'no AGENTS.md in this folder', { hint: 'run it in the project root (where vibe.config.ts is)' });
  const doc = readFileSync(file, 'utf8');
  const next = replaceBlock(doc, engineBlock(VERSION));
  if (next === undefined) throw new CliError('agents-markers-missing', 'AGENTS.md has no vibe-engine block', { expected: '<!-- vibe-engine:begin --> ... <!-- vibe-engine:end -->', hint: 'add both markers where the engine block should go, then run vibe agents update' });
  return { file, doc, next };
}

export const agentsUpdate = defineCommand<{ file: string; version: string; changed: boolean }>({
  name: 'agents update',
  summary: 'Rewrite the engine block of AGENTS.md (between the vibe-engine markers) for the installed engine version',
  flags: {},
  output: { file: 'AGENTS.md', version: 'engine version written in the block', changed: 'false when it was already up to date' },
  errors: ERRORS,
  async run({ io }) {
    const { doc, next } = load(io.cwd);
    if (next !== doc) writeFileSync(join(io.cwd, 'AGENTS.md'), next);
    return { file: 'AGENTS.md', version: VERSION, changed: next !== doc };
  },
  human: (o) => (o.changed ? `AGENTS.md: engine block updated to v${o.version}` : `AGENTS.md: engine block already at v${o.version}`),
});

export const agentsCheck = defineCommand<{ file: string; version: string; ok: true }>({
  name: 'agents check',
  summary: 'Fail if the engine block of AGENTS.md is not the one of the installed engine version',
  flags: {},
  output: { file: 'AGENTS.md', version: 'installed engine version', ok: 'always true (a stale block is an error)' },
  errors: { ...ERRORS, 'agents-stale': 'the engine block differs from the installed engine version' },
  async run({ io }) {
    const { doc, next } = load(io.cwd);
    if (next !== doc) throw new CliError('agents-stale', `AGENTS.md engine block is not the one of v${VERSION}`, { source: 'AGENTS.md', hint: 'vibe agents update' });
    return { file: 'AGENTS.md', version: VERSION, ok: true };
  },
  human: (o) => `ok · AGENTS.md engine block matches v${o.version}`,
});
