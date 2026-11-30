/**
 * Mantém o bloco da engine (templates/agents/AGENTS.engine.md) idêntico em
 * todo AGENTS.md de examples/projects e templates. Sem argumentos: falha se divergir.
 * Com --fix: reescreve o bloco. É o que `vibe agents update` fará nos projetos.
 */
import { readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const BEGIN = '<!-- vibe-engine:begin';
const END = '<!-- vibe-engine:end -->';
const block = readFileSync('templates/agents/AGENTS.engine.md', 'utf8').trim();

export function replaceBlock(doc: string, block: string): string {
  const start = doc.indexOf(BEGIN);
  const end = doc.indexOf(END);
  if (start < 0 || end < start) throw new Error('marcadores vibe-engine:begin/end ausentes');
  return doc.slice(0, start) + block + doc.slice(end + END.length);
}

const fix = process.argv.includes('--fix');
let stale = 0;
const dirs = ['examples/projects', 'templates'].flatMap((d) => readdirSync(d).map((name) => join(d, name)));
for (const dir of dirs) {
  const file = join(dir, 'AGENTS.md');
  if (!existsSync(file)) continue;
  const doc = readFileSync(file, 'utf8');
  const next = replaceBlock(doc, block);
  if (next === doc) continue;
  if (fix) writeFileSync(file, next);
  else { console.error(`${file}: bloco da engine desatualizado (rode: node scripts/sync-agent-files.ts --fix)`); stale++; }
}
if (stale) process.exit(1);
