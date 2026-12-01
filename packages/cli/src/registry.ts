/**
 * Registro único de comandos (ADR-0009). Cada comando declara flags, saída e
 * códigos de erro; `vibe help --tree --json` e o futuro adaptador MCP (#41)
 * saem daqui, sem lógica própria.
 */

export const SCHEMA = 'vibe.cli/1';

/**
 * Grupos de permissão do agente (#43). Cada comando declara o seu; `vibe.config.ts >
 * agent.capabilities` diz quais o agente tem (ver `policy.ts`).
 */
export const CAPABILITIES = {
  read: 'inspect the project, runs and sessions (writes nothing outside .vibe/)',
  run: 'run the game headless, in a session, in the browser on localhost or in a screenshot (writes only .vibe/)',
  test: 'run the project tests',
  'build:web': 'build the static site (and the server bundle of multiplayer games)',
  network: 'listen beyond 127.0.0.1 (vibe dev --host, vibe serve --host 0.0.0.0)',
  create: 'create a new project folder from a template',
  'write:src': 'edit src/ (reserved for file tools; the CLI does not edit code)',
  'write:tests': 'edit tests/ (reserved for file tools)',
  'build:server': 'build the game server (reserved; today build:web covers it)',
  'generate:assets': 'generate assets with paid AI providers (reserved; ai-asset-generation.md)',
} as const;

export type Capability = keyof typeof CAPABILITIES;

export interface FlagSpec {
  type: 'string' | 'number' | 'boolean';
  doc: string;
  default?: string | number | boolean;
  /** Usar a flag com valor diferente do padrão exige esta capability. */
  capability?: Capability;
  /** A flag é um caminho onde o comando escreve; no modo agente, precisa ficar dentro do projeto. */
  writes?: boolean;
}

export interface PositionalSpec {
  name: string;
  doc: string;
  required?: boolean;
}

export type FlagValues = Record<string, string | number | boolean | undefined>;

export interface CommandIO {
  cwd: string;
  /** A CLI roda para um agente (`VIBE_AGENT=1`): capabilities e limites padrão valem. */
  agent: boolean;
}

export interface CommandSpec<O extends object = object> {
  name: string;
  summary: string;
  /** Grupo de permissão: no modo agente, sem ele o comando falha com `capability-denied`. */
  capability: Capability;
  positionals?: PositionalSpec[];
  flags: Record<string, FlagSpec>;
  /** Campo da saída `--json` → descrição. */
  output: Record<string, string>;
  /** Lista fechada de códigos de erro → quando acontecem. */
  errors: Record<string, string>;
  run(args: { flags: FlagValues; positionals: string[]; io: CommandIO }): Promise<O>;
  /** Saída para humanos (sem `--json`). */
  human(out: O): string;
}

/** Códigos válidos em qualquer comando. */
export const GLOBAL_ERRORS: Record<string, string> = {
  'unknown-command': 'the command does not exist',
  usage: 'unknown flag, wrong flag type or missing argument',
  'capability-denied': 'agent mode (VIBE_AGENT=1) and the command, a flag or an output path needs a capability that vibe.config.ts > agent.capabilities does not grant; logged in .vibe/policy.ndjson',
  internal: 'a bug in the CLI itself',
};

export interface CliErrorFields {
  expected?: string;
  detail?: unknown;
  hint?: string;
  source?: string;
}

export class CliError extends Error {
  readonly code: string;
  readonly fields: CliErrorFields;

  constructor(code: string, message: string, fields: CliErrorFields = {}) {
    super(message);
    this.code = code;
    this.fields = fields;
  }

  toJSON() {
    return { schema: SCHEMA, error: { code: this.code, message: this.message, ...this.fields } };
  }
}

export function defineCommand<O extends object>(spec: CommandSpec<O>): CommandSpec<O> {
  return spec;
}
