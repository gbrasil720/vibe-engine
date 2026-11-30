/**
 * Mapas em texto (#111): o formato que agentes leem, escrevem e corrigem melhor.
 * Igual para 2D e 3D: `rows` (uma camada) ou `layers` (camadas de baixo para cima).
 * A legenda dá um nome a cada caractere; as regras são validadas na definição,
 * com linha e coluna. Os adapters (`tilemapFromGrid` no 2D) transformam em mundo.
 */
import { callSite } from './scene.ts';

export interface MapCell { x: number; y: number; z: number; char: string; kind: string }

export interface GridMap {
  readonly id: string;
  /** Colunas, linhas e camadas. */
  readonly width: number;
  readonly height: number;
  readonly depth: number;
  readonly legend: Readonly<Record<string, string>>;
  /** Caractere na célula (fora do mapa: '.'). */
  at(x: number, y: number, z?: number): string;
  /** Nome (da legenda) na célula, ou '' se vazia/fora. */
  kind(x: number, y: number, z?: number): string;
  /** A célula é de algum desses nomes ou caracteres? */
  is(x: number, y: number, match: Match, z?: number): boolean;
  /** Todas as células de um nome ou caractere, em ordem de leitura (camada, linha, coluna). */
  cells(match: Match): MapCell[];
  /** Trechos horizontais contínuos que casam com `match` (para colisores juntados). */
  runs(match: Match, z?: number): Array<{ x: number; y: number; z: number; length: number }>;
  /** Vizinhos que casam com `match` (para autotile). */
  neighbors(x: number, y: number, match: Match, z?: number): { left: boolean; right: boolean; up: boolean; down: boolean };
  /** O mapa com régua de colunas e números de linha (para `vibe map show` e agentes). */
  toString(): string;
}

/** Nome da legenda (`'ground'`), lista de nomes, ou caracteres (`'#='`). */
export type Match = string | readonly string[];

const EMPTY = new Set(['.', ' ']);
const ID = /^[a-z0-9]+(-[a-z0-9]+)*$/;

export function defineMap(id: string, spec: {
  /** Caractere → nome. `.` e espaço são vazios. */
  legend: Record<string, string>;
  rows?: readonly string[];
  /** 3D: camadas de baixo para cima, cada uma com as mesmas linhas×colunas. */
  layers?: ReadonlyArray<readonly string[]>;
  /** Caracteres que precisam de um destes nomes/caracteres embaixo (na mesma camada, linha de baixo). */
  needsBelow?: Record<string, Match>;
  /** Quantas vezes um caractere deve aparecer (ex.: `{ P: 1 }`). */
  exactly?: Record<string, number>;
}): GridMap {
  const where = callSite();
  const fail = (msg: string): never => { throw new Error(`map '${id}': ${msg}${where ? ` (at ${where})` : ''}`); };
  if (!ID.test(id)) fail('id must be kebab-case (ex.: \'level-1\')');
  if (!spec.rows === !spec.layers) fail('give either rows (2D) or layers (3D)');
  for (const ch of Object.keys(spec.legend)) if ([...ch].length !== 1 || EMPTY.has(ch)) fail(`legend key '${ch}' must be one character (not '.' or space)`);
  const layers = spec.layers ?? [spec.rows!];
  const height = layers[0]?.length ?? 0;
  const width = layers[0]?.[0]?.length ?? 0;
  if (height === 0 || width === 0) fail('map is empty');
  const known = Object.keys(spec.legend).join(' ');
  layers.forEach((rows, z) => {
    if (rows.length !== height) fail(`layer ${z} has ${rows.length} rows, expected ${height}`);
    rows.forEach((row, y) => {
      if ([...row].length !== width) fail(`${z ? `layer ${z} ` : ''}row ${y} has ${[...row].length} columns, expected ${width}`);
      [...row].forEach((ch, x) => { if (!EMPTY.has(ch) && !(ch in spec.legend)) fail(`${z ? `layer ${z} ` : ''}row ${y} col ${x}: unknown character '${ch}' (legend: ${known}, empty: . or space)`); });
    });
  });

  const grid = layers.map((rows) => rows.map((row) => [...row]));
  const at = (x: number, y: number, z = 0) => grid[z]?.[y]?.[x] ?? '.';
  const matcher = (match: Match) => {
    const names = new Set(typeof match === 'string' ? [match] : match);
    const chars = typeof match === 'string' && !Object.values(spec.legend).includes(match) ? new Set([...match]) : new Set<string>();
    return (ch: string) => !EMPTY.has(ch) && (chars.has(ch) || names.has(spec.legend[ch] ?? ''));
  };

  const map: GridMap = {
    id, width, height, depth: layers.length, legend: spec.legend,
    at,
    kind: (x, y, z = 0) => spec.legend[at(x, y, z)] ?? '',
    is: (x, y, match, z = 0) => matcher(match)(at(x, y, z)),
    cells(match) {
      const ok = matcher(match);
      const out: MapCell[] = [];
      grid.forEach((rows, z) => rows.forEach((row, y) => row.forEach((char, x) => { if (ok(char)) out.push({ x, y, z, char, kind: spec.legend[char]! }); })));
      return out;
    },
    runs(match, z = 0) {
      const ok = matcher(match);
      const out: Array<{ x: number; y: number; z: number; length: number }> = [];
      for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
          if (!ok(at(x, y, z))) continue;
          const start = x;
          while (x + 1 < width && ok(at(x + 1, y, z))) x++;
          out.push({ x: start, y, z, length: x - start + 1 });
        }
      }
      return out;
    },
    neighbors(x, y, match, z = 0) {
      const ok = matcher(match);
      return { left: ok(at(x - 1, y, z)), right: ok(at(x + 1, y, z)), up: ok(at(x, y - 1, z)), down: ok(at(x, y + 1, z)) };
    },
    toString() {
      const pad = String(height - 1).length;
      const ruler = (n: (i: number) => string) => `${' '.repeat(pad + 1)}${Array.from({ length: width }, (_, i) => n(i)).join('')}`;
      const out: string[] = [];
      grid.forEach((rows, z) => {
        if (layers.length > 1) out.push(`layer ${z}`);
        if (width > 10) out.push(ruler((i) => (i % 10 === 0 ? String(Math.floor(i / 10) % 10) : ' ')));
        out.push(ruler((i) => String(i % 10)));
        rows.forEach((row, y) => out.push(`${String(y).padStart(pad)} ${row.join('')}`));
      });
      out.push(`legend: ${Object.entries(spec.legend).map(([c, n]) => `${c} ${n}`).join(' · ')}`);
      return out.join('\n');
    },
  };

  for (const [ch, below] of Object.entries(spec.needsBelow ?? {})) {
    for (const c of map.cells(ch)) if (!map.is(c.x, c.y + 1, below, c.z)) fail(`${c.z ? `layer ${c.z} ` : ''}row ${c.y} col ${c.x}: '${ch}' (${spec.legend[ch]}) needs ${typeof below === 'string' ? `'${below}'` : below.join('/')} below it`);
  }
  for (const [ch, n] of Object.entries(spec.exactly ?? {})) {
    const found = map.cells(ch).length;
    if (found !== n) fail(`expected exactly ${n} '${ch}' (${spec.legend[ch] ?? 'not in legend'}), found ${found}`);
  }
  return map;
}
