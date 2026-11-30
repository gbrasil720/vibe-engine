/**
 * Input por ações (RFC-001 §12). O jogo lê ações (`jump`, `move`), nunca
 * teclas. Teclado, gamepad, testes e agentes escrevem nas mesmas ações.
 * O input é amostrado uma vez por tick e gravado (só mudanças) para replay.
 */

type Binding = Record<string, unknown>;

export type ActionSpec =
  | ({ type: 'button'; local?: boolean } & Binding)
  | ({ type: 'axis'; local?: boolean } & Binding)
  | ({ type: 'vector2'; local?: boolean } & Binding)
  | ({ type: 'number'; local?: boolean; min?: number; max?: number; derived?: boolean } & Binding);

export type InputMap = Record<string, ActionSpec>;
export type InputValue = boolean | number | [number, number];

export interface InputDef<M extends InputMap = InputMap> {
  readonly actions: Readonly<M>;
}

const ACTION = /^[a-z][a-zA-Z0-9]*$/;

export function defineInput<M extends InputMap>(actions: M): InputDef<M> {
  for (const [name, spec] of Object.entries(actions)) {
    if (!ACTION.test(name)) throw new Error(`defineInput: action '${name}' must be camelCase (ex.: 'jump', 'hotbarScroll')`);
    if (!['button', 'axis', 'vector2', 'number'].includes(spec.type)) throw new Error(`defineInput: action '${name}' has unknown type '${spec.type}'`);
  }
  return { actions };
}

/** Leitura do input de um jogador no tick atual. */
export interface InputState {
  /** Botão segurado neste tick. */
  down(action: string): boolean;
  /** Botão apertado neste tick (não estava no anterior). */
  pressed(action: string): boolean;
  /** Botão solto neste tick. */
  released(action: string): boolean;
  /** Eixo em [-1, 1]. */
  axis(action: string): number;
  /** Vetor 2D, cada componente em [-1, 1]. */
  vector(action: string): [number, number];
  number(action: string): number;
}

export interface InputChange {
  frame: number;
  player: string;
  action: string;
  value: InputValue;
}

const neutral = (spec: ActionSpec): InputValue => (spec.type === 'button' ? false : spec.type === 'vector2' ? [0, 0] : 0);
const same = (a: InputValue, b: InputValue) => (Array.isArray(a) && Array.isArray(b) ? a[0] === b[0] && a[1] === b[1] : a === b);

/** Estado de input do world. Uso interno: o jogo lê por `ctx.input`/`ctx.inputOf`. */
export interface InputSamples {
  current: Record<string, Record<string, InputValue>>;
  previous: Record<string, Record<string, InputValue>>;
}

export class InputBuffer {
  /** Valores "ao vivo", escritos por dispositivos, testes e agentes. */
  private readonly live = new Map<string, Map<string, InputValue>>();
  /** Amostra do tick atual e do anterior, por jogador. */
  private current = new Map<string, Map<string, InputValue>>();
  private previous = new Map<string, Map<string, InputValue>>();
  /** Botões que devem soltar sozinhos depois de um tick amostrado (`press`). */
  private readonly taps = new Set<string>();
  private readonly scheduled: InputChange[] = [];
  private readonly log: InputChange[] = [];

  readonly def: InputDef;

  constructor(def: InputDef) {
    this.def = def;
  }

  set(player: string, action: string, value: InputValue): void {
    const spec = this.spec(action);
    this.live.set(player, this.live.get(player) ?? new Map());
    this.live.get(player)!.set(action, this.normalize(action, spec, value));
  }

  /** Aperta e solta: fica `down` por exatamente um tick amostrado. */
  press(player: string, action: string): void {
    if (this.spec(action).type !== 'button') throw new Error(`input.press('${action}'): only buttons can be pressed`);
    this.set(player, action, true);
    this.taps.add(`${player}\u0000${action}`);
  }

  /** Agenda mudanças para ticks futuros (replay de partida gravada). */
  schedule(changes: readonly InputChange[]): void {
    for (const c of changes) {
      this.spec(c.action);
      this.scheduled.push(c);
    }
    this.scheduled.sort((a, b) => a.frame - b.frame);
  }

  /** Chamado pelo world no início de cada tick. */
  sample(frame: number): void {
    while (this.scheduled.length > 0 && this.scheduled[0]!.frame <= frame) {
      const c = this.scheduled.shift()!;
      this.set(c.player, c.action, c.value);
    }
    this.previous = this.current;
    this.current = new Map();
    for (const [player, values] of this.live) {
      const snap = new Map<string, InputValue>();
      for (const [action, value] of values) snap.set(action, Array.isArray(value) ? [value[0], value[1]] : value);
      this.current.set(player, snap);
      // Grava só o que mudou desde o tick anterior: é isso que o replay reproduz.
      for (const [action, value] of snap) {
        const before = this.previous.get(player)?.get(action) ?? neutral(this.spec(action));
        if (!same(before, value) && !this.spec(action).local) this.log.push({ frame, player, action, value: Array.isArray(value) ? [value[0], value[1]] : value });
      }
    }
    for (const key of this.taps) {
      const [player, action] = key.split('\u0000') as [string, string];
      this.live.get(player)?.set(action, false);
    }
    this.taps.clear();
  }

  /** Amostras do tick atual e do anterior, por jogador (estado de rede: edges como `pressed` dependem das duas). */
  samples(): InputSamples {
    const dump = (m: Map<string, Map<string, InputValue>>) => Object.fromEntries([...m].map(([p, v]) => [p, Object.fromEntries([...v].map(([a, x]) => [a, Array.isArray(x) ? [x[0], x[1]] as [number, number] : x]))]));
    return { current: dump(this.current), previous: dump(this.previous) };
  }

  /** Volta as amostras (reconciliação). Os valores "ao vivo" de cada jogador passam a ser a última amostra, menos os de `keepLive`. */
  restoreSamples(s: InputSamples, keepLive: readonly string[] = []): void {
    const load = (o: InputSamples['current']) => new Map(Object.entries(o).map(([p, v]) => [p, new Map(Object.entries(v).map(([a, x]) => [a, Array.isArray(x) ? [x[0], x[1]] as [number, number] : x]))]));
    this.current = load(s.current);
    this.previous = load(s.previous);
    for (const [player, values] of this.current) if (!keepLive.includes(player)) this.live.set(player, new Map(values));
    this.taps.clear();
  }

  /** Valores "ao vivo" e toques pendentes de um jogador (o cliente de rede guarda antes de reconciliar e devolve depois). */
  liveOf(player: string): { values: Record<string, InputValue>; taps: string[] } {
    const values = Object.fromEntries([...(this.live.get(player) ?? new Map())].map(([a, v]) => [a, Array.isArray(v) ? [v[0], v[1]] as [number, number] : v]));
    const taps = [...this.taps].filter((k) => k.startsWith(`${player}\u0000`)).map((k) => k.slice(player.length + 1));
    return { values, taps };
  }

  setLive(player: string, s: { values: Record<string, InputValue>; taps: string[] }): void {
    this.live.set(player, new Map(Object.entries(s.values)));
    for (const k of [...this.taps]) if (k.startsWith(`${player}\u0000`)) this.taps.delete(k);
    for (const a of s.taps) this.taps.add(`${player}\u0000${a}`);
  }

  recorded(): InputChange[] {
    return this.log.map((c) => ({ ...c, value: Array.isArray(c.value) ? [c.value[0], c.value[1]] : c.value }));
  }

  state(player: string): InputState {
    const read = (action: string, type: ActionSpec['type']) => {
      const spec = this.spec(action);
      if (spec.type !== type) throw new Error(`input '${action}' is a ${spec.type}, not a ${type}`);
      return { now: this.current.get(player)?.get(action) ?? neutral(spec), before: this.previous.get(player)?.get(action) ?? neutral(spec) };
    };
    return {
      down: (a) => read(a, 'button').now === true,
      pressed: (a) => { const v = read(a, 'button'); return v.now === true && v.before !== true; },
      released: (a) => { const v = read(a, 'button'); return v.now !== true && v.before === true; },
      axis: (a) => read(a, 'axis').now as number,
      vector: (a) => { const v = read(a, 'vector2').now as [number, number]; return [v[0], v[1]]; },
      number: (a) => read(a, 'number').now as number,
    };
  }

  private spec(action: string): ActionSpec {
    const spec = this.def.actions[action];
    if (!spec) throw new Error(`unknown input action '${action}' (known: ${Object.keys(this.def.actions).join(', ')})`);
    return spec;
  }

  private normalize(action: string, spec: ActionSpec, value: InputValue): InputValue {
    const finite = (n: unknown) => typeof n === 'number' && Number.isFinite(n);
    const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));
    switch (spec.type) {
      case 'button':
        if (typeof value !== 'boolean') throw new Error(`input '${action}' is a button: expected boolean, got ${JSON.stringify(value)}`);
        return value;
      case 'axis':
        if (!finite(value)) throw new Error(`input '${action}' is an axis: expected number, got ${JSON.stringify(value)}`);
        return clamp(value as number, -1, 1);
      case 'vector2':
        if (!Array.isArray(value) || value.length !== 2 || !finite(value[0]) || !finite(value[1])) throw new Error(`input '${action}' is a vector2: expected [x, y], got ${JSON.stringify(value)}`);
        return [clamp(value[0], -1, 1), clamp(value[1], -1, 1)];
      case 'number':
        if (!finite(value)) throw new Error(`input '${action}' is a number: expected number, got ${JSON.stringify(value)}`);
        // O servidor recorta valores fora da faixa: o cliente não consegue mandar um pitch impossível.
        return clamp(value as number, spec.min ?? -Infinity, spec.max ?? Infinity);
    }
  }
}
