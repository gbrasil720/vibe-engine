/** `vibe map show <id>` e `vibe map check`: mapas em texto (`*.map.ts`, #111). */
import { CliError, defineCommand } from './registry.ts';
import { PROJECT_ERRORS, loadProject } from './project.ts';

type MapOutput =
  | { action: 'show'; id: string; file: string; width: number; height: number; depth: number; legend: Record<string, string>; text: string }
  | { action: 'check'; maps: Array<{ id: string; file: string; width: number; height: number; depth: number }> };

export const map = defineCommand<MapOutput>({
  name: 'map',
  capability: 'read',
  summary: 'Text maps (*.map.ts): show one with a coordinate ruler, or check that all of them load and pass their rules',
  positionals: [{ name: 'action', doc: 'show | check', required: true }, { name: 'id', doc: 'map id (for show)' }],
  flags: {},
  output: { 'show: id, file, width, height, depth, legend, text': 'the map with column ruler and row numbers', 'check: maps': 'every map found (id, file, size)' },
  errors: { ...PROJECT_ERRORS, 'map-not-found': 'no *.map.ts defines that id' },
  async run({ positionals, io }) {
    const [action, id] = positionals;
    if (action !== 'show' && action !== 'check') throw new CliError('usage', `vibe map ${action ?? ''}: expected 'show <id>' or 'check'`, { expected: 'show | check', hint: 'vibe map show level-1' });
    const project = await loadProject(io.cwd); // carregar = validar: defineMap checa as regras e aponta linha/coluna
    if (action === 'check') return { action, maps: project.maps.map((m) => ({ id: m.id, file: m.file, width: m.def.width, height: m.def.height, depth: m.def.depth })) };
    const found = project.maps.find((m) => m.id === id);
    if (!found) throw new CliError('map-not-found', `map '${id ?? ''}' was not found`, { expected: 'an id from a *.map.ts', detail: { maps: project.maps.map((m) => m.id) } });
    const m = found.def;
    return { action, id: m.id, file: found.file, width: m.width, height: m.height, depth: m.depth, legend: { ...m.legend }, text: m.toString() };
  },
  human(o) {
    if (o.action === 'show') return `${o.id} · ${o.width}×${o.height}${o.depth > 1 ? `×${o.depth}` : ''} · ${o.file}\n${o.text}`;
    return o.maps.length ? `ok · ${o.maps.length} maps\n${o.maps.map((m) => `  ${m.id.padEnd(14)} ${m.width}×${m.height}${m.depth > 1 ? `×${m.depth}` : ''}  ${m.file}`).join('\n')}` : 'no maps (add src/<id>.map.ts with export default defineMap(...))';
  },
});
