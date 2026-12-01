/**
 * Shaders (#125, ADR-0010): `defineShader(id, { fragment, uniforms })` em
 * `*.shader.ts`, GLSL ES 3.0. Aqui fica só o que roda headless: definição,
 * validação dos uniforms, o componente `PostEffect`, a conversão de valores e o
 * mapeamento do log de compilação da GPU para arquivo e linha. Os renderers
 * montam o prelúdio de cada alvo (Pixi, Babylon) e compilam.
 */
import { defineComponent } from './component.ts';
import { t, type Field, type Fields } from './schema.ts';
import type { World } from './world.ts';
import { componentById } from './component.ts';

/** `filter`: efeito de imagem (sprite 2D e pós-processamento 2D/3D). `mesh`: superfície 3D. */
export type ShaderKind = 'filter' | 'mesh';

export interface ShaderSpec<U extends Fields = Fields> {
  kind?: ShaderKind;
  /** GLSL ES 3.0 com `void main()`. Os uniforms declarados, `time` e as entradas do alvo já vêm declarados (ver ADR-0010). */
  fragment: string;
  /** Só `kind: 'mesh'`: troca o vertex shader padrão. */
  vertex?: string;
  /** `t.number()` → float, `t.int()` → int, `t.color()` → vec4, `t.vec2()`, `t.vec3()`. */
  uniforms?: U;
  /** Só `filter` em sprite: pixels a mais em volta do sprite (contorno, brilho). */
  padding?: number;
}

export interface ShaderDef {
  readonly id: string;
  readonly kind: ShaderKind;
  readonly fragment: string;
  readonly vertex: string | null;
  readonly uniforms: Fields;
  readonly padding: number;
}

/** Onde o código do shader está, para o erro de compilação apontar arquivo e linha. */
export interface ShaderOrigin { file: string; fragmentLine?: number; vertexLine?: number }

export const GLSL_TYPES: Record<string, string> = { number: 'float', int: 'int', color: 'vec4', vec2: 'vec2', vec3: 'vec3' };
/** Nomes que os prelúdios usam. `time` pode ser declarado (é preenchido sozinho). */
const RESERVED = new Set(['vUv', 'vArea', 'vNormal', 'vPosition', 'finalColor', 'main', 'worldToScreen', 'worldScale', 'areaToUv']);
const UNIFORM_NAME = /^[a-z][A-Za-z0-9_]*$/;

export function defineShader<U extends Fields>(id: string, spec: ShaderSpec<U>): ShaderDef {
  const fail = (msg: string): never => { throw new Error(`defineShader('${id}'): ${msg}`); };
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(id)) fail('id must be kebab-case (ex.: \'water\', \'hit-flash\')');
  const kind = spec.kind ?? 'filter';
  if (kind !== 'filter' && kind !== 'mesh') fail(`kind: expected 'filter' or 'mesh', got ${JSON.stringify(kind)}`);
  if (typeof spec.fragment !== 'string' || !/\bvoid\s+main\s*\(/.test(spec.fragment)) fail('fragment: expected GLSL ES 3.0 source with void main()');
  if (spec.vertex !== undefined && kind !== 'mesh') fail("vertex: only kind 'mesh' takes a vertex shader (filters use the engine's)");
  if (spec.vertex !== undefined && (typeof spec.vertex !== 'string' || !/\bvoid\s+main\s*\(/.test(spec.vertex))) fail('vertex: expected GLSL ES 3.0 source with void main()');
  if (/^\s*#version/m.test(spec.fragment) || /^\s*#version/m.test(spec.vertex ?? '')) fail('do not write #version: the engine adds it (GLSL ES 3.0)');
  const uniforms = (spec.uniforms ?? {}) as Fields;
  for (const [name, f] of Object.entries(uniforms)) {
    if (!UNIFORM_NAME.test(name)) fail(`uniforms.${name}: names start with a lowercase letter and use letters, digits and _`);
    if (RESERVED.has(name)) fail(`uniforms.${name}: '${name}' is reserved by the engine`);
    if (!f || typeof f.check !== 'function' || !(f.kind in GLSL_TYPES)) fail(`uniforms.${name}: expected t.number(), t.int(), t.color(), t.vec2() or t.vec3(), got ${f?.kind ? `t.${f.kind}()` : JSON.stringify(f)}`);
    if (name === 'time' && f.kind !== 'number') fail('uniforms.time: time is a float (t.number()), filled in by the engine');
  }
  const padding = spec.padding ?? 0;
  if (!(Number.isInteger(padding) && padding >= 0)) fail(`padding: expected an integer >= 0, got ${padding}`);
  return Object.freeze({ id, kind, fragment: spec.fragment, vertex: spec.vertex ?? null, uniforms, padding });
}

export function isShaderDef(v: unknown): v is ShaderDef {
  return typeof v === 'object' && v !== null && typeof (v as ShaderDef).id === 'string' && typeof (v as ShaderDef).fragment === 'string' && ((v as ShaderDef).kind === 'filter' || (v as ShaderDef).kind === 'mesh');
}

export type UniformValue = number | string | { x: number; y: number } | { x: number; y: number; z: number };

/**
 * Campo de schema para os uniforms de um componente (`SpriteShader`, `PostEffect`, `MeshShader`):
 * `{ nome: número | cor | vec2 | vec3 }`. Conferir contra a definição do shader é com `shaderUseProblem`.
 */
export function uniformsField(): Field<Record<string, UniformValue>> {
  const ok = (v: unknown) => (typeof v === 'number' && Number.isFinite(v)) || (typeof v === 'string' && /^#([0-9a-f]{6}|[0-9a-f]{8})$/i.test(v))
    || (typeof v === 'object' && v !== null && !Array.isArray(v) && Object.keys(v).every((k) => ['x', 'y', 'z'].includes(k)) && Object.values(v).every((n) => typeof n === 'number' && Number.isFinite(n)));
  return {
    kind: 'uniforms',
    options: {},
    create: () => ({}),
    check(v, path) {
      if (typeof v !== 'object' || v === null || Array.isArray(v)) return `${path}: expected { name: number | '#color' | { x, y, z? } }, got ${JSON.stringify(v)}`;
      for (const [k, item] of Object.entries(v)) if (!ok(item)) return `${path}.${k}: expected a finite number, a color '#rrggbb' or { x, y, z? }, got ${JSON.stringify(item)}`;
      return null;
    },
  };
}

/**
 * Pós-processamento: cada entidade com `PostEffect` é uma passada na tela inteira,
 * em ordem de `order` (empate: id). Systems escrevem os uniforms; o renderer só lê.
 */
export const PostEffect = defineComponent('PostEffect', {
  shader: t.string({ doc: "id de um shader 'filter' (preset ou *.shader.ts)" }),
  uniforms: uniformsField(),
  order: t.int({ doc: 'menor desenha antes' }),
});

/**
 * Problema no uso de um shader por um componente, ou `null`: id inexistente (com sugestão),
 * tipo errado (mesh num sprite) ou uniform não declarado / do tipo errado.
 */
export function shaderUseProblem(shaders: Readonly<Record<string, ShaderDef>>, use: { shader: string; uniforms: Record<string, unknown> }, kind: ShaderKind, path: string): { code: 'shader-missing' | 'shader-invalid'; message: string } | null {
  const def = shaders[use.shader];
  if (!def) {
    const near = Object.keys(shaders).filter((id) => shaders[id]!.kind === kind && (id.includes(use.shader) || use.shader.includes(id) || id[0] === use.shader[0]));
    return { code: 'shader-missing', message: `${path}.shader: unknown shader '${use.shader}'${near.length ? ` (did you mean ${near.map((n) => `'${n}'`).join(', ')}?)` : ''}; define it with defineShader('${use.shader}', ...) in a *.shader.ts or use a preset (${Object.keys(shaders).filter((id) => shaders[id]!.kind === kind).join(', ')})` };
  }
  if (def.kind !== kind) return { code: 'shader-invalid', message: `${path}.shader: '${def.id}' is a ${def.kind} shader, expected a ${kind} shader here` };
  for (const [name, value] of Object.entries(use.uniforms)) {
    if (name === 'time') return { code: 'shader-invalid', message: `${path}.uniforms.time: time is filled in by the engine (simulation seconds); do not write it` };
    const f = def.uniforms[name];
    if (!f) return { code: 'shader-invalid', message: `${path}.uniforms.${name}: shader '${def.id}' has no uniform '${name}' (has: ${Object.keys(def.uniforms).filter((n) => n !== 'time').join(', ') || 'none'})` };
    const err = f.check(value, `${path}.uniforms.${name}`);
    if (err) return { code: 'shader-invalid', message: err };
  }
  return null;
}

/** Componentes que usam shader e o tipo esperado de cada um. Os do 2D e do 3D são achados pelo id (só existem se o pacote foi carregado). */
const USERS: Array<[string, ShaderKind]> = [['PostEffect', 'filter'], ['SpriteShader', 'filter'], ['MeshShader', 'mesh']];

/** Todos os problemas de shader no estado atual do world (o `vibe check` roda isso depois do primeiro tick de cada cena). */
export function shaderProblems(world: World, shaders: Readonly<Record<string, ShaderDef>>): Array<{ code: 'shader-missing' | 'shader-invalid'; message: string; entity: string }> {
  const out: Array<{ code: 'shader-missing' | 'shader-invalid'; message: string; entity: string }> = [];
  for (const [id, kind] of USERS) {
    const def = componentById(id);
    if (!def) continue;
    for (const e of world.query(def)) {
      const p = shaderUseProblem(shaders, e.read(def) as { shader: string; uniforms: Record<string, unknown> }, kind, `${e.id}.${id}`);
      if (p) out.push({ ...p, entity: e.id });
    }
  }
  return out;
}

/**
 * Valores dos uniforms para a GPU: default da definição, sobrescrito pelo componente.
 * Cor vira `[r, g, b, a]` em 0..1; vec2/vec3 viram arrays. `time` fica de fora (o renderer põe).
 */
export function uniformValues(def: ShaderDef, values: Record<string, unknown> = {}): Record<string, number | number[]> {
  const out: Record<string, number | number[]> = {};
  for (const [name, f] of Object.entries(def.uniforms)) {
    if (name === 'time') continue;
    const v = name in values ? values[name] : f.create();
    out[name] = f.kind === 'color' ? colorToVec4(v as string)
      : f.kind === 'vec2' ? [(v as { x: number }).x, (v as { y: number }).y]
      : f.kind === 'vec3' ? [(v as { x: number }).x, (v as { y: number }).y, (v as { z: number }).z]
      : (v as number);
  }
  return out;
}

export function colorToVec4(hex: string): number[] {
  const n = (i: number) => parseInt(hex.slice(i, i + 2), 16) / 255;
  return [n(1), n(3), n(5), hex.length === 9 ? n(7) : 1];
}

/** Declarações GLSL dos uniforms do shader (sem `time`, que o prelúdio já declara). */
export function uniformDeclarations(def: ShaderDef): string[] {
  return Object.entries(def.uniforms).filter(([n]) => n !== 'time').map(([n, f]) => `uniform ${GLSL_TYPES[f.kind]} ${n};`);
}

/**
 * Linha (1-based) do arquivo onde o código do shader começa: acha o texto do
 * template literal no arquivo. `null` se o código foi montado por concatenação.
 */
export function shaderSourceLine(fileText: string, source: string): number | null {
  const i = fileText.indexOf(source);
  return i < 0 ? null : fileText.slice(0, i).split('\n').length;
}

/**
 * Log de compilação da GPU (`ERROR: 0:12: 'foo' : undeclared identifier`) → linhas
 * `arquivo:linha: mensagem`. `prelude` = linhas que a engine pôs antes do código do
 * usuário; `line` = linha do arquivo onde o código começa. Erro dentro do prelúdio
 * (nome que conflita com a engine) aponta para a definição.
 */
export function mapShaderLog(log: string, at: { file: string; line?: number; prelude: number }): string[] {
  const out: string[] = [];
  for (const raw of log.split('\n')) {
    const text = raw.trim();
    if (!text || text === '\0') continue;
    const m = /^(?:ERROR|WARNING):\s*\d+:(\d+):\s*(.*)$/.exec(text);
    if (!m) { out.push(`${at.file}: ${text}`); continue; }
    const n = Number(m[1]) - at.prelude;
    if (n < 1) out.push(`${at.file}: ${m[2]} (in the engine prelude: a uniform name may clash with the engine)`);
    else out.push(at.line ? `${at.file}:${at.line + n - 1}: ${m[2]}` : `${at.file}: shader line ${n}: ${m[2]}`);
  }
  return out;
}

/** O pedaço do WebGL2 que a compilação usa (estrutural: o core não depende do DOM). */
export interface GlslCompiler {
  readonly VERTEX_SHADER: number;
  readonly FRAGMENT_SHADER: number;
  readonly COMPILE_STATUS: number;
  createShader(type: number): unknown;
  shaderSource(shader: any, source: string): void;
  compileShader(shader: any): void;
  getShaderParameter(shader: any, pname: number): unknown;
  getShaderInfoLog(shader: any): string | null;
  deleteShader(shader: any): void;
}

/**
 * Compila `prelude + código` no contexto WebGL2 (com `#version 300 es`) só para ler o log.
 * Erro: lança com cada linha já em `arquivo:linha`. Os renderers chamam antes de entregar o shader ao Pixi/Babylon,
 * que somam linhas próprias e não devolvem o log.
 */
export function compileGlsl(gl: GlslCompiler, stage: 'vertex' | 'fragment', prelude: string, source: string, def: ShaderDef, origin: ShaderOrigin | undefined): void {
  const shader = gl.createShader(stage === 'vertex' ? gl.VERTEX_SHADER : gl.FRAGMENT_SHADER);
  // `#include<...>` é expandido pelo Babylon, não pela GPU: some aqui (a linha fica, vazia, e a contagem não muda).
  const full = `#version 300 es\n${prelude}\n${source}`.replace(/^[ \t]*#include\s*<[^>\n]*>.*$/gm, '');
  gl.shaderSource(shader, full);
  gl.compileShader(shader);
  const ok = gl.getShaderParameter(shader, gl.COMPILE_STATUS);
  const log = ok ? '' : gl.getShaderInfoLog(shader) ?? 'unknown error';
  gl.deleteShader(shader);
  if (ok) return;
  const file = origin?.file ?? `shader '${def.id}' (engine preset)`;
  const line = stage === 'vertex' ? origin?.vertexLine : origin?.fragmentLine;
  const lines = mapShaderLog(log, { file, prelude: prelude.split('\n').length + 1, ...(line ? { line } : {}) });
  throw new Error(`shader '${def.id}' (${stage}) failed to compile:\n${lines.join('\n')}`);
}

/**
 * Para o browser: módulos `*.shader.ts` (glob do bundler) + o texto de cada arquivo (`?raw`)
 * → definições e a origem de cada uma (arquivo e linha do código).
 */
export function shadersFromModules(modules: Record<string, unknown>, sources: Record<string, string> = {}): { defs: ShaderDef[]; origins: Record<string, ShaderOrigin> } {
  const defs: ShaderDef[] = [];
  const origins: Record<string, ShaderOrigin> = {};
  for (const [path, mod] of Object.entries(modules)) {
    const file = path.replace(/^\//, '');
    for (const v of new Set(Object.values(mod as Record<string, unknown>))) {
      if (!isShaderDef(v) || defs.includes(v)) continue;
      if (defs.some((d) => d.id === v.id)) throw new Error(`shader id '${v.id}' is defined twice (${origins[v.id]?.file} and ${file})`);
      defs.push(v);
      const text = sources[path];
      const fragmentLine = text ? shaderSourceLine(text, v.fragment) : null;
      const vertexLine = text && v.vertex ? shaderSourceLine(text, v.vertex) : null;
      origins[v.id] = { file, ...(fragmentLine ? { fragmentLine } : {}), ...(vertexLine ? { vertexLine } : {}) };
    }
  }
  return { defs, origins };
}
