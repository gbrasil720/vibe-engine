/**
 * Mantém o bloco da engine (templates/agents/AGENTS.engine.md) idêntico em
 * todo AGENTS.md de examples/projects e templates. Sem argumentos: falha se divergir.
 * Com --fix: reescreve o bloco. Nos projetos, `vibe agents update` faz o mesmo (com a versão instalada no marcador).
 */
import { readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { engineBlock, replaceBlock } from '../packages/cli/src/create.ts';

const block = engineBlock();

const fix = process.argv.includes('--fix');
let stale = 0;
const dirs = ['examples/projects', 'templates'].flatMap((d) => readdirSync(d).map((name) => join(d, name)));
for (const dir of dirs) {
  const file = join(dir, 'AGENTS.md');
  if (!existsSync(file)) continue;
  const doc = readFileSync(file, 'utf8');
  const next = replaceBlock(doc, block);
  if (next === undefined) { console.error(`${file}: marcadores vibe-engine:begin/end ausentes`); stale++; continue; }
  if (next === doc) continue;
  if (fix) writeFileSync(file, next);
  else { console.error(`${file}: bloco da engine desatualizado (rode: node scripts/sync-agent-files.ts --fix)`); stale++; }
}
if (stale) process.exit(1);
