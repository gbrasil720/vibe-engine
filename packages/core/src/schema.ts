/**
 * Schema `t.*` (RFC-001 §3): descreve dados JSON de componentes, saves e
 * queries. Dá o tipo TS inferido, o default e a validação com caminho do erro.
 */

/** Opções reservadas para a RFC-004 (rede); guardadas, ainda sem efeito. */
export interface NetOptions {
  net?: 'server' | 'predicted' | 'local';
  visibility?: 'owner';
}

export interface FieldOptions<T> extends NetOptions {
  default?: T;
  doc?: string;
}

export interface Field<T> {
  readonly kind: string;
  readonly options: Readonly<FieldOptions<T>> & Record<string, unknown>;
  /** Valor default novo (nunca compartilhado entre entidades). */
  create(): T;
  /** Mensagem de erro ou null. `path` é usado na mensagem (`Player.speed`). */
  check(value: unknown, path: string): string | null;
}

export type Infer<F> = F extends Field<infer T> ? T : never;
export type Fields = Record<string, Field<any>>;
export type InferFields<S extends Fields> = { [K in keyof S]: Infer<S[K]> };

export type AssetKind = 'image' | 'model' | 'audio' | 'font' | 'data' | 'tilemap';
export const ASSET_ID = /^[a-z0-9_-]+(\/[a-z0-9_.-]+)*$/;

const describe = (v: unknown) =>
  v === null ? 'null' : Array.isArray(v) ? 'array' : typeof v === 'number' && !Number.isFinite(v) ? String(v) : typeof v === 'object' ? 'object' : `${typeof v} ${JSON.stringify(v)}`;

function field<T>(kind: string, fallback: () => T, options: FieldOptions<T> & Record<string, unknown>, check: (v: unknown, path: string) => string | null): Field<T> {
  if (options.default !== undefined) {
    const err = check(options.default, '<default>');
    if (err) throw new Error(`invalid default for t.${kind}: ${err}`);
  }
  return {
    kind,
    options,
    create: () => (options.default !== undefined ? structuredClone(options.default) : fallback()),
    check,
  };
}

interface NumberOptions extends FieldOptions<number> { min?: number; max?: number; unit?: string }

function numberCheck(kind: 'number' | 'int', o: NumberOptions) {
  return (v: unknown, path: string) => {
    if (typeof v !== 'number' || !Number.isFinite(v)) return `${path}: expected finite number, got ${describe(v)}`;
    if (kind === 'int' && !Number.isInteger(v)) return `${path}: expected integer, got ${v}`;
    if (o.min !== undefined && v < o.min) return `${path}: expected >= ${o.min}, got ${v}`;
    if (o.max !== undefined && v > o.max) return `${path}: expected <= ${o.max}, got ${v}`;
    return null;
  };
}

function struct<S extends Fields>(fields: S) {
  const create = () => Object.fromEntries(Object.entries(fields).map(([k, f]) => [k, f.create()])) as InferFields<S>;
  const check = (v: unknown, path: string): string | null => {
    if (typeof v !== 'object' || v === null || Array.isArray(v)) return `${path}: expected object, got ${describe(v)}`;
    for (const key of Object.keys(v)) if (!(key in fields)) return `${path}.${key}: unknown field`;
    for (const [k, f] of Object.entries(fields)) {
      const err = f.check((v as Record<string, unknown>)[k], `${path}.${k}`);
      if (err) return err;
    }
    return null;
  };
  return { create, check };
}

const vecFields = (keys: readonly string[]) => Object.fromEntries(keys.map((k) => [k, t.number()])) as Fields;

export const t = {
  number: (o: NumberOptions = {}): Field<number> => field('number', () => 0, o as never, numberCheck('number', o)),
  int: (o: NumberOptions = {}): Field<number> => field('int', () => 0, o as never, numberCheck('int', o)),

  boolean: (o: FieldOptions<boolean> = {}): Field<boolean> =>
    field('boolean', () => false, o as never, (v, p) => (typeof v === 'boolean' ? null : `${p}: expected boolean, got ${describe(v)}`)),

  string: (o: FieldOptions<string> & { maxLength?: number } = {}): Field<string> =>
    field('string', () => '', o as never, (v, p) => {
      if (typeof v !== 'string') return `${p}: expected string, got ${describe(v)}`;
      if (o.maxLength !== undefined && v.length > o.maxLength) return `${p}: expected at most ${o.maxLength} chars, got ${v.length}`;
      return null;
    }),

  enum: <const V extends readonly (string | number)[]>(values: V, o: FieldOptions<V[number]> = {}): Field<V[number]> => {
    if (values.length === 0) throw new Error('t.enum needs at least one value');
    return field('enum', () => values[0] as V[number], { ...o, values } as never, (v, p) =>
      values.includes(v as V[number]) ? null : `${p}: expected one of ${JSON.stringify(values)}, got ${describe(v)}`);
  },

  vec2: (o: FieldOptions<{ x: number; y: number }> = {}) => objectField<{ x: number; y: number }>('vec2', vecFields(['x', 'y']), o),
  vec3: (o: FieldOptions<{ x: number; y: number; z: number }> = {}) => objectField<{ x: number; y: number; z: number }>('vec3', vecFields(['x', 'y', 'z']), o),
  quat: (o: FieldOptions<{ x: number; y: number; z: number; w: number }> = {}) =>
    objectField<{ x: number; y: number; z: number; w: number }>('quat', vecFields(['x', 'y', 'z', 'w']), { default: { x: 0, y: 0, z: 0, w: 1 }, ...o }),

  color: (o: FieldOptions<string> = {}): Field<string> =>
    field('color', () => '#ffffff', o as never, (v, p) =>
      typeof v === 'string' && /^#([0-9a-f]{6}|[0-9a-f]{8})$/i.test(v) ? null : `${p}: expected color '#rrggbb' or '#rrggbbaa', got ${describe(v)}`),

  /**
   * Referência a um asset pelo id lógico (caminho sob `assets/` sem extensão:
   * `'sprites/coin'`). `''` = nenhum. O world valida contra o catálogo do projeto.
   */
  asset: (kind: AssetKind, o: FieldOptions<string> = {}): Field<string> =>
    field('asset', () => '', { ...o, assetKind: kind } as never, (v, p) =>
      typeof v === 'string' && (v === '' || ASSET_ID.test(v)) ? null : `${p}: expected an asset id like 'sprites/coin' (path under assets/ without extension), got ${describe(v)}`),

  /** Referência a outra entidade, por id. `null` = nenhuma. */
  entity: (o: FieldOptions<string | null> = {}): Field<string | null> =>
    field('entity', () => null, o as never, (v, p) => (v === null || (typeof v === 'string' && v !== '') ? null : `${p}: expected entity id or null, got ${describe(v)}`)),

  array: <T>(item: Field<T>, o: FieldOptions<T[]> & { maxLength?: number } = {}): Field<T[]> =>
    field('array', () => [], { ...o, item } as never, (v, p) => {
      if (!Array.isArray(v)) return `${p}: expected array, got ${describe(v)}`;
      if (o.maxLength !== undefined && v.length > o.maxLength) return `${p}: expected at most ${o.maxLength} items, got ${v.length}`;
      for (let i = 0; i < v.length; i++) {
        const err = item.check(v[i], `${p}[${i}]`);
        if (err) return err;
      }
      return null;
    }),

  record: <T>(key: Field<string>, value: Field<T>, o: FieldOptions<Record<string, T>> = {}): Field<Record<string, T>> =>
    field('record', () => ({}), { ...o, key, value } as never, (v, p) => {
      if (typeof v !== 'object' || v === null || Array.isArray(v)) return `${p}: expected object, got ${describe(v)}`;
      for (const [k, item] of Object.entries(v)) {
        const err = key.check(k, `${p}{key}`) ?? value.check(item, `${p}.${k}`);
        if (err) return err;
      }
      return null;
    }),

  object: <S extends Fields>(fields: S, o: FieldOptions<InferFields<S>> = {}): Field<InferFields<S>> => objectField('object', fields, o),

  /** Valor que pode faltar. Ausente = `null` (JSON não tem `undefined`). */
  optional: <T>(inner: Field<T>, o: FieldOptions<T | null> = {}): Field<T | null> =>
    field('optional', () => null, { ...o, inner } as never, (v, p) => (v === null ? null : inner.check(v, p))),
};

function objectField<T>(kind: string, fields: Fields, o: FieldOptions<T>): Field<T> {
  const s = struct(fields);
  return field(kind, s.create as () => T, { ...o, fields } as never, s.check);
}

/** Valida e completa um objeto contra um conjunto de campos. Lança com o caminho do erro. */
export function createFromFields<S extends Fields>(fields: S, input: Partial<InferFields<S>> | undefined, path: string): InferFields<S> {
  const s = struct(fields);
  const value = s.create();
  if (input) {
    for (const [k, v] of Object.entries(input)) {
      if (!(k in fields)) throw new Error(`${path}.${k}: unknown field`);
      if (v !== undefined) (value as Record<string, unknown>)[k] = structuredClone(v);
    }
  }
  const err = s.check(value, path);
  if (err) throw new Error(err);
  return value;
}

/** Valida um objeto completo (ex.: depois de um system escrever). */
export function checkFields(fields: Fields, value: unknown, path: string): string | null {
  return struct(fields).check(value, path);
}

/** Todas as referências a asset dentro de um valor, com o caminho de cada uma (para validar contra o catálogo). */
export function assetRefs(fields: Fields, value: unknown, path: string): Array<{ path: string; id: string; kind: AssetKind }> {
  const out: Array<{ path: string; id: string; kind: AssetKind }> = [];
  const walk = (f: Field<any>, v: unknown, p: string) => {
    const o = f.options as Record<string, any>;
    if (f.kind === 'asset') { if (typeof v === 'string' && v !== '') out.push({ path: p, id: v, kind: o.assetKind }); return; }
    if (f.kind === 'optional') { if (v !== null) walk(o.inner, v, p); return; }
    if (v === null || typeof v !== 'object') return;
    if (f.kind === 'array') (v as unknown[]).forEach((item, i) => walk(o.item, item, `${p}[${i}]`));
    else if (f.kind === 'record') for (const [k, item] of Object.entries(v)) walk(o.value, item, `${p}.${k}`);
    else if (o.fields) for (const [k, sub] of Object.entries(o.fields as Fields)) walk(sub, (v as Record<string, unknown>)[k], `${p}.${k}`);
  };
  for (const [k, f] of Object.entries(fields)) walk(f, (value as Record<string, unknown>)?.[k], `${path}.${k}`);
  return out;
}
