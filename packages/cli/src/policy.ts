/**
 * Policy do agente (#43). Com `VIBE_AGENT=1` no ambiente (o agente declara; o
 * adaptador MCP, #41, vai ligar sempre), cada comando só roda se o grupo dele
 * estiver em `vibe.config.ts > agent.capabilities` (sem a chave: o padrão abaixo).
 * Também exigem capability as flags que a declaram (`dev --host` → `network`), e
 * flags de caminho de saída (`writes`) não podem sair da pasta do projeto.
 *
 * Bloqueio → `capability-denied` com o motivo, e uma linha em `.vibe/policy.ndjson`.
 * É uma trava para agentes cooperativos, não um sandbox: quem roda shell pode tirar
 * a variável. O isolamento de verdade é do harness do agente (permissões de shell).
 */
import { appendFileSync, existsSync, mkdirSync } from 'node:fs';
import { isAbsolute, join, relative, resolve, sep } from 'node:path';
import { CAPABILITIES, CliError, type Capability, type CommandSpec, type FlagValues } from './registry.ts';
import { CONFIG_FILE, loadConfig } from './project.ts';

/** Sem `agent.capabilities`: não instala, não publica, não abre rede, não cria projeto fora deste. */
export const DEFAULT_AGENT_CAPABILITIES: Capability[] = ['read', 'write:src', 'write:tests', 'run', 'test', 'build:web', 'build:server'];

export const isAgent = (env: Record<string, string | undefined>) => env.VIBE_AGENT === '1' || env.VIBE_AGENT === 'true';

export const policyLogFile = (root: string) => join(root, '.vibe', 'policy.ndjson');

/** Uma linha por decisão da policy (bloqueio ou limite estourado). */
export function logPolicy(root: string, entry: { kind: 'capability-denied' | 'limit-exceeded'; command: string; reason: string; [k: string]: unknown }) {
  try {
    mkdirSync(join(root, '.vibe'), { recursive: true });
    appendFileSync(policyLogFile(root), `${JSON.stringify({ at: new Date().toISOString(), ...entry })}\n`);
  } catch { /* sem onde gravar: o erro do comando ainda leva o motivo */ }
}

export async function grantedCapabilities(root: string): Promise<string[]> {
  if (!existsSync(join(root, CONFIG_FILE))) return DEFAULT_AGENT_CAPABILITIES;
  return (await loadConfig(root)).agent?.capabilities ?? DEFAULT_AGENT_CAPABILITIES;
}

/** No modo agente: falha com `capability-denied` (e registra) se o comando não é permitido. */
export async function authorize(cmd: CommandSpec, flags: FlagValues, root: string): Promise<void> {
  const granted = await grantedCapabilities(root);
  const deny = (reason: string, detail: Record<string, unknown>): never => {
    logPolicy(root, { kind: 'capability-denied', command: cmd.name, reason, ...detail });
    throw new CliError('capability-denied', reason, { detail: { ...detail, granted }, hint: `ask the human: only they run it or change ${CONFIG_FILE} > agent.capabilities (see .vibe/policy.ndjson)` });
  };
  const unknown = granted.filter((c) => !(c in CAPABILITIES));
  if (unknown.length) deny(`${CONFIG_FILE} > agent.capabilities has unknown names: ${unknown.join(', ')}`, { unknown, known: Object.keys(CAPABILITIES) });
  const need = (cap: Capability, why: string) => {
    if (!granted.includes(cap)) deny(`${why} needs the '${cap}' capability (${CAPABILITIES[cap]})`, { capability: cap });
  };
  need(cmd.capability, `vibe ${cmd.name}`);
  for (const [name, f] of Object.entries(cmd.flags)) {
    const v = flags[name];
    if (v === undefined || v === f.default) continue;
    if (f.capability) need(f.capability, `vibe ${cmd.name} --${name}`);
    if (f.writes && typeof v === 'string') {
      const rel = relative(root, resolve(root, v));
      if (rel.split(sep)[0] === '..' || isAbsolute(rel)) deny(`vibe ${cmd.name} --${name} ${v} writes outside the project`, { flag: name, path: v });
    }
  }
}
