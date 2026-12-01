import { uiThemeProblem, type UiTheme } from './ui-theme.ts';

/**
 * `vibe.config.ts` (RFC-001 §2): um por projeto, lido pela CLI. Cenas,
 * componentes e eventos vêm da descoberta por sufixo, não daqui.
 */

export interface VibeConfig {
  name?: string;
  dimension: '2d' | '3d';
  /** Ticks por segundo. Padrão 60. */
  tickRate?: number;
  /** Cena que `vibe run`/`vibe dev` abrem sem `--scene`. */
  startScene?: string;
  /** Caminho do `*.input.ts`, relativo ao `vibe.config.ts`. */
  input?: string;
  render?: { width?: number; height?: number; background?: string; scale?: 'integer' | 'fit' };
  /** Física do adapter da dimensão. `false` desliga. Padrão: ligada, com os padrões do adapter. */
  physics?: false | { gravity?: [number, number] | [number, number, number]; pixelsPerMeter?: number };
  /**
   * Volume inicial por bus (0..1), no browser. Som posicional (#119): até `refDistance` o volume é cheio,
   * cai com `rolloff` e para de cair em `maxDistance` (px em 2D, metros em 3D; padrões 300/2000/1 e 5/60/1).
   */
  audio?: { volumes?: Partial<Record<'master' | 'music' | 'sfx' | 'ui', number>>; refDistance?: number; maxDistance?: number; rolloff?: number };
  /**
   * Multiplayer (RFC-004): com isto, `vibe dev` sobe o servidor do jogo junto e o
   * browser vira cliente (predição + reconciliação). `vibe serve` roda o servidor.
   */
  /** `lagCompensation`: ajuste da lag compensation das consultas com `by` (ver NetServerOptions); `false` desliga. */
  net?: { port?: number; url?: string; snapshotEvery?: number; maxPlayers?: number; lagCompensation?: { maxTicks?: number; tolerance?: { px?: number; m?: number } } | false };
  /** Tema da UI: fonte, cor e estilos nomeados com estados (`ui.styles.button`, `UiStyle({ use })`). */
  ui?: UiTheme;
  /**
   * Modo agente da CLI (`VIBE_AGENT=1`, #43): `capabilities` substitui o padrão (read, write:src,
   * write:tests, run, test, build:web, build:server); `limits` em segundos (0 = sem limite) vale
   * para `vibe run`, `vibe test` e `vibe session start`, com ou sem modo agente.
   */
  agent?: { capabilities?: string[]; limits?: { timeout?: number; cpu?: number } };
}

const KEYS = ['name', 'dimension', 'tickRate', 'startScene', 'input', 'render', 'physics', 'audio', 'net', 'ui', 'agent'];

export function defineConfig(config: VibeConfig): VibeConfig {
  const fail = (msg: string): never => { throw new Error(`defineConfig: ${msg}`); };
  if (!config || typeof config !== 'object') fail('expected an object');
  for (const key of Object.keys(config)) if (!KEYS.includes(key)) fail(`unknown key '${key}' (known: ${KEYS.join(', ')})`);
  if (config.dimension !== '2d' && config.dimension !== '3d') fail(`dimension: expected '2d' or '3d', got ${JSON.stringify(config.dimension)}`);
  if (config.tickRate !== undefined && (!Number.isInteger(config.tickRate) || config.tickRate <= 0)) fail(`tickRate: expected a positive integer, got ${config.tickRate}`);
  if (config.startScene !== undefined && !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(config.startScene)) fail(`startScene: expected a kebab-case scene id, got ${JSON.stringify(config.startScene)}`);
  if (config.input !== undefined && !String(config.input).endsWith('.input.ts')) fail(`input: expected a path to a *.input.ts file, got ${JSON.stringify(config.input)}`);
  const g = config.physics ? config.physics.gravity : undefined;
  if (g !== undefined && (!Array.isArray(g) || g.length !== (config.dimension === '2d' ? 2 : 3) || !g.every(Number.isFinite))) fail(`physics.gravity: expected [${config.dimension === '2d' ? 'x, y' : 'x, y, z'}], got ${JSON.stringify(g)}`);
  if (config.net !== undefined && (typeof config.net !== 'object' || (config.net.port !== undefined && !Number.isInteger(config.net.port)))) fail(`net: expected { port?, url?, snapshotEvery?, maxPlayers?, lagCompensation? }, got ${JSON.stringify(config.net)}`);
  const lag = config.net?.lagCompensation;
  if (lag !== undefined && lag !== false && (typeof lag !== 'object' || lag === null
    || (lag.maxTicks !== undefined && !(Number.isInteger(lag.maxTicks) && lag.maxTicks >= 0))
    || (lag.tolerance !== undefined && (typeof lag.tolerance !== 'object' || [lag.tolerance.px, lag.tolerance.m].some((v) => v !== undefined && !(typeof v === 'number' && v >= 0))))))
    fail(`net.lagCompensation: expected false or { maxTicks?: integer ≥ 0, tolerance?: { px?: number ≥ 0, m?: number ≥ 0 } }, got ${JSON.stringify(lag)}`);
  const a = config.audio;
  if (a !== undefined) {
    const num = (v: unknown, ok: (n: number) => boolean) => v === undefined || (typeof v === 'number' && ok(v));
    const valid = typeof a === 'object' && a !== null
      && Object.keys(a).every((k) => ['volumes', 'refDistance', 'maxDistance', 'rolloff'].includes(k))
      && (a.volumes === undefined || (typeof a.volumes === 'object' && Object.entries(a.volumes).every(([k, v]) => ['master', 'music', 'sfx', 'ui'].includes(k) && num(v, (n) => n >= 0 && n <= 1))))
      && num(a.refDistance, (n) => n > 0) && num(a.maxDistance, (n) => n >= (a.refDistance ?? 0) && n > 0) && num(a.rolloff, (n) => n >= 0);
    if (!valid) fail(`audio: expected { volumes?: { master|music|sfx|ui: 0..1 }, refDistance?: number > 0, maxDistance?: number ≥ refDistance, rolloff?: number ≥ 0 }, got ${JSON.stringify(a)}`);
  }
  const ag = config.agent;
  if (ag !== undefined) {
    const secs = (v: unknown) => v === undefined || (typeof v === 'number' && v >= 0);
    const valid = typeof ag === 'object' && ag !== null && Object.keys(ag).every((k) => k === 'capabilities' || k === 'limits')
      && (ag.capabilities === undefined || (Array.isArray(ag.capabilities) && ag.capabilities.every((c) => typeof c === 'string')))
      && (ag.limits === undefined || (typeof ag.limits === 'object' && ag.limits !== null && Object.keys(ag.limits).every((k) => k === 'timeout' || k === 'cpu') && secs(ag.limits.timeout) && secs(ag.limits.cpu)));
    if (!valid) fail(`agent: expected { capabilities?: string[], limits?: { timeout?: seconds ≥ 0, cpu?: seconds ≥ 0 } }, got ${JSON.stringify(ag)}`);
  }
  const ui = config.ui === undefined ? null : uiThemeProblem(config.ui);
  if (ui) fail(`ui: ${ui}`);
  return config;
}
