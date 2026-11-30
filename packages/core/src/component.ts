/**
 * `defineComponent(id, campos, opções?)` (RFC-001 §3). O componente é dado
 * puro: chamar `Player({ speed: 200 })` cria um `ComponentInit` validado,
 * com defaults nos campos omitidos.
 */
import { createFromFields, checkFields, type Fields, type InferFields, type NetOptions } from './schema.ts';

export interface ComponentInit<T = unknown> {
  readonly component: ComponentDef<T>;
  readonly value: T;
}

export interface ComponentDef<T = unknown> {
  (values?: Partial<T>): ComponentInit<T>;
  readonly id: string;
  readonly fields: Fields;
  /** Opções do componente inteiro (rede, reservado para a RFC-004). */
  readonly options: Readonly<NetOptions>;
  /** Só para tipos: `typeof Player.Type`. */
  readonly Type: T;
  /** Erro de validação (com caminho) ou null. */
  check(value: unknown): string | null;
}

const ID = /^[A-Z][A-Za-z0-9]*$/;

/** Componentes por id, para reconstruir estado vindo da rede (o último definido vence: HMR e testes redefinem). */
const registry = new Map<string, ComponentDef<any>>();

export function componentById(id: string): ComponentDef<any> | undefined {
  return registry.get(id);
}

export function defineComponent<S extends Fields>(id: string, fields: S, options: NetOptions = {}): ComponentDef<InferFields<S>> {
  if (!ID.test(id)) throw new Error(`defineComponent: id '${id}' must be PascalCase (ex.: 'Player', 'RigidBody2D')`);
  type T = InferFields<S>;
  const make = (values?: Partial<T>): ComponentInit<T> => ({ component: def, value: createFromFields(fields, values, id) });
  const def = Object.assign(make, {
    fields,
    options,
    Type: undefined as unknown as T,
    check: (value: unknown) => checkFields(fields, value, id),
  }) as unknown as ComponentDef<T>;
  // `name` de função é read-only; `id` é a propriedade pública.
  Object.defineProperty(def, 'id', { value: id, enumerable: true });
  registry.set(id, def);
  return def;
}
