/**
 * Saves (RFC-001 §11, #56): schema `t.*` versionado com migrações. Dentro do
 * tick a API é síncrona (cache em memória); as gravações vão para o store
 * depois do tick. Store por ambiente: memória (testes/headless), arquivo
 * (Node), IndexedDB (browser), sem mudar o código do jogo.
 */
import { checkFields, createFromFields, type Fields, type InferFields } from './schema.ts';
import { defineEvent } from './event.ts';

export interface SaveDef<F extends Fields = Fields> {
  readonly id: string;
  readonly version: number;
  readonly schema: F;
  readonly migrations: Readonly<Record<number, (previous: any) => unknown>>;
  /** Só para tipos. */
  readonly Type: InferFields<F>;
}

const ID = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const SLOT = /^[a-z0-9]+(-[a-z0-9]+)*$/;

export function defineSave<F extends Fields>(id: string, spec: { version: number; schema: F; migrations?: Record<number, (previous: any) => unknown> }): SaveDef<F> {
  if (!ID.test(id)) throw new Error(`defineSave: id '${id}' must be kebab-case (ex.: 'progress')`);
  if (!Number.isInteger(spec.version) || spec.version < 1) throw new Error(`defineSave('${id}'): version must be an integer >= 1`);
  for (let v = 2; v <= spec.version; v++) if (!spec.migrations?.[v]) throw new Error(`defineSave('${id}'): version ${spec.version} needs migrations: { ${v}: (v${v - 1}) => v${v} }`);
  createFromFields(spec.schema, undefined, id); // defaults válidos
  return { id, version: spec.version, schema: spec.schema, migrations: spec.migrations ?? {}, Type: undefined as never };
}

/** Onde os saves moram. Leitura síncrona de um cache carregado antes do jogo começar. */
export interface SaveStore {
  read(key: string): string | undefined;
  write(key: string, value: string): void;
  remove(key: string): void;
  keys(): string[];
}

export function memorySaveStore(initial: Record<string, string> = {}): SaveStore {
  const data = new Map(Object.entries(initial));
  return {
    read: (k) => data.get(k),
    write: (k, v) => { data.set(k, v); },
    remove: (k) => { data.delete(k); },
    keys: () => [...data.keys()].sort(),
  };
}

export const SaveWritten = defineEvent<{ save: string; slot: string }>('save.written');
export const SaveCorrupted = defineEvent<{ save: string; slot: string; problem: string }>('save.corrupted');

export interface SavesApi {
  load<F extends Fields>(save: SaveDef<F>, slot?: string): InferFields<F>;
  save<F extends Fields>(save: SaveDef<F>, slot: string, value: InferFields<F>): void;
  update<F extends Fields>(save: SaveDef<F>, slot: string, fn: (value: InferFields<F>) => void): void;
  exists(save: SaveDef<any>, slot?: string): boolean;
  reset(save: SaveDef<any>, slot?: string): void;
  list(save: SaveDef<any>): string[];
}

const key = (save: SaveDef<any>, slot: string) => {
  if (!SLOT.test(slot)) throw new Error(`save slot '${slot}' must be kebab-case (ex.: 'auto', 'slot-1')`);
  return `${save.id}/${slot}`;
};

/**
 * Lê um slot: aplica migrações e valida. Corrompido (JSON inválido, versão
 * futura, schema errado) → defaults + problema, nunca exceção.
 */
export function readSave<F extends Fields>(store: SaveStore, save: SaveDef<F>, slot: string): { value: InferFields<F>; problem: string | null } {
  const raw = store.read(key(save, slot));
  const defaults = () => createFromFields(save.schema, undefined, save.id);
  if (raw === undefined) return { value: defaults(), problem: null };
  try {
    const envelope = JSON.parse(raw) as { version: number; data: unknown };
    if (!Number.isInteger(envelope?.version)) throw new Error('missing version');
    if (envelope.version > save.version) throw new Error(`version ${envelope.version} is newer than this game (${save.version})`);
    let data = envelope.data;
    for (let v = envelope.version + 1; v <= save.version; v++) {
      const migrate = save.migrations[v];
      if (!migrate) throw new Error(`no migration from version ${v - 1} to ${v}`);
      data = migrate(data);
    }
    const problem = checkFields(save.schema, data, save.id);
    if (problem) throw new Error(problem);
    return { value: structuredClone(data) as InferFields<F>, problem: null };
  } catch (err) {
    return { value: defaults(), problem: (err as Error).message };
  }
}

export function encodeSave(save: SaveDef<any>, value: unknown): string {
  const problem = checkFields(save.schema, value, save.id);
  if (problem) throw new Error(`saves.save('${save.id}'): ${problem}`);
  return JSON.stringify({ version: save.version, data: value });
}

export { key as saveKey };
