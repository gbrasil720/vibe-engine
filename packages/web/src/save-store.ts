/**
 * Saves no browser (IndexedDB). Carrega tudo antes do jogo começar (a API de
 * save é síncrona no tick) e grava em segundo plano.
 */
import type { SaveStore } from '@vibe-engine/core';

export async function indexedDbSaveStore(name: string): Promise<SaveStore> {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open(`vibe-saves:${name}`, 1);
    req.onupgradeneeded = () => req.result.createObjectStore('saves');
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  const cache = new Map<string, string>();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction('saves', 'readonly');
    const cursor = tx.objectStore('saves').openCursor();
    cursor.onsuccess = () => {
      const c = cursor.result;
      if (!c) return resolve();
      cache.set(String(c.key), String(c.value));
      c.continue();
    };
    cursor.onerror = () => reject(cursor.error);
  });
  const run = (fn: (s: IDBObjectStore) => void) => { const tx = db.transaction('saves', 'readwrite'); fn(tx.objectStore('saves')); };
  return {
    read: (k) => cache.get(k),
    write: (k, v) => { cache.set(k, v); run((s) => s.put(v, k)); },
    remove: (k) => { cache.delete(k); run((s) => s.delete(k)); },
    keys: () => [...cache.keys()].sort(),
  };
}
