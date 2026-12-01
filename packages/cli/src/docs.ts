/** `vibe docs show [topic]` e `vibe docs search <termo>`: os docs da engine que saem no pacote, na versão instalada (#67, ADR-0009). */
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { CliError, defineCommand } from './registry.ts';
import { PKG, VERSION } from './create.ts';

const DOCS = join(PKG, 'docs');
const topics = () => readdirSync(DOCS).filter((f) => f.endsWith('.md')).map((f) => f.slice(0, -3)).sort();
const read = (topic: string) => readFileSync(join(DOCS, `${topic}.md`), 'utf8');

export const docsShow = defineCommand<{ topic: string; file: string; version: string; text: string }>({
  name: 'docs show',
  summary: 'Print an engine doc for the installed version (no topic: the index)',
  positionals: [{ name: 'topic', doc: 'ecs, scenes, physics, ui, ... (vibe docs show lists them)' }],
  flags: {},
  output: { topic: 'topic shown', file: 'path of the markdown file', version: 'engine version', text: 'markdown' },
  errors: { 'doc-not-found': 'no doc with that topic' },
  async run({ positionals }) {
    const topic = (positionals[0] ?? 'index').replace(/\.md$/, '');
    if (!topics().includes(topic)) throw new CliError('doc-not-found', `no doc '${topic}'`, { expected: topics().join(' | '), hint: 'vibe docs search "<term>"' });
    return { topic, file: join(DOCS, `${topic}.md`), version: VERSION, text: read(topic) };
  },
  human: (o) => o.text,
});

export const docsSearch = defineCommand<{ query: string; version: string; matches: Array<{ topic: string; line: number; text: string }> }>({
  name: 'docs search',
  summary: 'Search the engine docs of the installed version (case-insensitive, every word must appear on the line)',
  positionals: [{ name: 'query', doc: 'words to find, e.g. "raycast by"', required: true }],
  flags: { limit: { type: 'number', default: 30, doc: 'maximum matches' } },
  output: { query: 'the search', version: 'engine version', matches: 'topic, line number and text of each matching line' },
  errors: {},
  async run({ positionals, flags }) {
    const query = positionals[0] ?? '';
    const words = query.toLowerCase().split(/\s+/).filter(Boolean);
    if (!words.length) throw new CliError('usage', 'missing search term', { expected: 'vibe docs search "<term>"' });
    const matches = topics().flatMap((topic) => read(topic).split('\n').map((text, i) => ({ topic, line: i + 1, text: text.trim() })))
      .filter((m) => words.every((w) => m.text.toLowerCase().includes(w)))
      .slice(0, flags.limit as number);
    return { query, version: VERSION, matches };
  },
  human: (o) => (o.matches.length ? o.matches.map((m) => `${m.topic}:${m.line}  ${m.text}`).join('\n') : `no match for '${o.query}' (vibe docs show lists the topics)`),
});
