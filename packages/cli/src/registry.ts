/**
 * Registro único de comandos (ADR-0009). Cada comando declara flags, saída e
 * códigos de erro; `vibe help --tree --json` e o futuro adaptador MCP (#41)
 * saem daqui, sem lógica própria.
 */

export const SCHEMA = 'vibe.cli/1';

export interface FlagSpec {
  type: 'string' | 'number' | 'boolean';
  doc: string;
  default?: string | number | boolean;
}

export interface PositionalSpec {
  name: string;
  doc: string;
  required?: boolean;
}

export type FlagValues = Record<string, string | number | boolean | undefined>;

export interface CommandIO {
  cwd: string;
}

export interface CommandSpec<O extends object = object> {
  name: string;
  summary: string;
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
