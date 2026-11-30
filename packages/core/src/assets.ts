/**
 * Ids e tipos de asset (RFC-001 §12): o id é o caminho sob `assets/` sem
 * extensão. Puro, usado pela CLI (catálogo em disco) e pelo browser (lista do bundler).
 */
import { ASSET_ID, type AssetKind } from './schema.ts';

const KINDS: Record<string, AssetKind> = {
  png: 'image', jpg: 'image', jpeg: 'image', webp: 'image',
  glb: 'model', gltf: 'model',
  ogg: 'audio', mp3: 'audio', wav: 'audio',
  woff2: 'font', ttf: 'font',
  json: 'data', csv: 'data',
  tmj: 'tilemap', ldtk: 'tilemap',
};

/** Tipo pelo arquivo, ou `null` se não é asset (`.meta.json`, `.txt`, sem extensão). */
export function assetKindOf(file: string): AssetKind | null {
  if (file.endsWith('.meta.json')) return null;
  return KINDS[file.split('.').pop()!.toLowerCase()] ?? null;
}

/** `'sprites/coin.png'` (relativo a `assets/`) → `'sprites/coin'`. Lança se o nome não serve de id. */
export function assetIdOf(relPath: string): string {
  const id = relPath.replace(/\\/g, '/').replace(/^\.?\/?/, '').replace(/\.[^./]+$/, '');
  if (!ASSET_ID.test(id)) throw new Error(`asset '${relPath}': file and folder names must be lowercase letters, digits, '-', '_' or '.' (the id would be '${id}')`);
  return id;
}

/**
 * Lista de arquivos do bundler (`import.meta.glob('./assets/**', { query: '?url', import: 'default', eager: true })`)
 * → `{ id: url }`, só com assets reconhecidos.
 */
export function assetUrls(files: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [path, url] of Object.entries(files)) {
    const rel = path.replace(/^.*?assets\//, '');
    if (assetKindOf(rel)) out[assetIdOf(rel)] = url;
  }
  return out;
}

/**
 * `.meta.json` ao lado de uma imagem (opcional). Com `frame`, a imagem é uma
 * folha de sprites: frames numerados da esquerda para a direita, de cima para baixo.
 */
export interface SpriteSheetMeta {
  frame?: { width: number; height: number; spacing?: number; margin?: number };
  /** Bordas da skin 9-slice (UI), em pixels da imagem: um número para os 4 lados ou `[topo, direita, baixo, esquerda]`. */
  slice?: number | [number, number, number, number];
  animations?: Record<string, { frames: number[]; fps?: number; loop?: boolean }>;
}

/** Quantos frames cabem na imagem com essa grade. */
export function sheetFrameCount(meta: SpriteSheetMeta, imageWidth: number, imageHeight: number): number {
  if (!meta.frame) return 1; // só `slice`: a imagem inteira
  const { width, height, spacing = 0, margin = 0 } = meta.frame;
  const cols = Math.floor((imageWidth - 2 * margin + spacing) / (width + spacing));
  const rows = Math.floor((imageHeight - 2 * margin + spacing) / (height + spacing));
  return Math.max(0, cols) * Math.max(0, rows);
}

/** Retângulo do frame `index` na imagem. */
export function sheetFrameRect(meta: SpriteSheetMeta, imageWidth: number, index: number): { x: number; y: number; width: number; height: number } | null {
  if (!meta.frame) return null;
  const { width, height, spacing = 0, margin = 0 } = meta.frame;
  const cols = Math.floor((imageWidth - 2 * margin + spacing) / (width + spacing));
  return { x: margin + (index % cols) * (width + spacing), y: margin + Math.floor(index / cols) * (height + spacing), width, height };
}

/** Problema no meta (grade que não cabe, frame fora da folha, fps inválido) ou `null`. */
export function sheetMetaProblem(meta: unknown, imageWidth: number, imageHeight: number): string | null {
  const m = meta as SpriteSheetMeta;
  if (!m || typeof m !== 'object' || !(m.frame || m.slice !== undefined)) return 'expected { frame: { width, height }, animations? } or { slice }';
  if (m.slice !== undefined) {
    const s = typeof m.slice === 'number' ? [m.slice, m.slice, m.slice, m.slice] : m.slice;
    if (!Array.isArray(s) || s.length !== 4 || !s.every((n) => Number.isInteger(n) && n >= 0)) return `slice: expected a non-negative integer or [top, right, bottom, left], got ${JSON.stringify(m.slice)}`;
    if (s[0]! + s[2]! >= imageHeight || s[1]! + s[3]! >= imageWidth) return `slice ${JSON.stringify(m.slice)} leaves no middle in the ${imageWidth}x${imageHeight} image`;
  }
  if (!m.frame) return null;
  const { width, height } = m.frame;
  if (!(Number.isInteger(width) && width > 0 && Number.isInteger(height) && height > 0)) return `frame: width and height must be positive integers, got ${JSON.stringify(m.frame)}`;
  const count = sheetFrameCount(m, imageWidth, imageHeight);
  if (count === 0) return `frame ${width}x${height} does not fit the ${imageWidth}x${imageHeight} image`;
  for (const [name, a] of Object.entries(m.animations ?? {})) {
    if (!Array.isArray(a?.frames) || a.frames.length === 0) return `animations.${name}: frames must be a non-empty array`;
    const bad = a.frames.find((f) => !Number.isInteger(f) || f < 0 || f >= count);
    if (bad !== undefined) return `animations.${name}: frame ${bad} is outside the sheet (0..${count - 1})`;
    if (a.fps !== undefined && !(a.fps > 0)) return `animations.${name}: fps must be > 0, got ${a.fps}`;
  }
  return null;
}

/** `import.meta.glob('./assets/**\/*.meta.json', { eager: true, import: 'default' })` → `{ id: meta }`. */
export function assetMetas(files: Record<string, unknown>): Record<string, SpriteSheetMeta> {
  const out: Record<string, SpriteSheetMeta> = {};
  for (const [path, meta] of Object.entries(files)) out[assetIdOf(path.replace(/^.*?assets\//, '').replace(/\.meta\.json$/, '.png'))] = meta as SpriteSheetMeta;
  return out;
}
