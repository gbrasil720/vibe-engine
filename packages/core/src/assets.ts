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
