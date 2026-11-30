/** Saves em arquivo (Node): um JSON por slot em `<dir>/<save>/<slot>.json`. Lido inteiro na criação. */
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import type { SaveStore } from '@vibe-engine/core';

export function fileSaveStore(dir: string): SaveStore {
  const cache = new Map<string, string>();
  if (existsSync(dir)) {
    for (const save of readdirSync(dir, { withFileTypes: true }).filter((d) => d.isDirectory())) {
      for (const f of readdirSync(join(dir, save.name)).filter((n) => n.endsWith('.json'))) cache.set(`${save.name}/${f.slice(0, -5)}`, readFileSync(join(dir, save.name, f), 'utf8'));
    }
  }
  const file = (key: string) => join(dir, `${key}.json`);
  return {
    read: (k) => cache.get(k),
    write: (k, v) => { cache.set(k, v); mkdirSync(dirname(file(k)), { recursive: true }); writeFileSync(file(k), v); },
    remove: (k) => { cache.delete(k); rmSync(file(k), { force: true }); },
    keys: () => [...cache.keys()].sort(),
  };
}
