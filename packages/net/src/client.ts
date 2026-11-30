/**
 * Cliente com predição e reconciliação (RFC-004). O cliente roda o mesmo jogo à
 * frente do servidor: aplica o próprio input na hora (sem esperar a rede), manda
 * o input marcado com o tick, e a cada snapshot volta ao estado oficial e
 * re-simula os ticks que o servidor ainda não viu com o input que guardou. Os
 * outros jogadores seguem o último input conhecido até o próximo snapshot.
 */
import type { InputValue, NetState, World } from '@vibe-engine/core';
import { PROTOCOL, type Link, type ServerMessage } from './protocol.ts';

export interface NetClientOptions {
  version?: string;
  /** Ticks de input que o cliente tenta manter na fila do servidor. Padrão 2. */
  targetBuffer?: number;
}

export interface NetClient {
  /** Um passo do relógio fixo: troca mensagens, reconcilia e avança 0, 1 ou 2 ticks (ajuste fino do adiantamento). */
  tick(): void;
  /** Input do jogador deste cliente (teclado/gamepad/agente escrevem aqui). */
  readonly input: { set(action: string, value: InputValue): void; press(action: string): void };
  readonly player: string | null;
  readonly ready: boolean;
  readonly rejected: { code: string; message: string } | null;
  readonly stats: { snapshots: number; resimTicks: number; lead: number; buffer: number };
}

export function createNetClient(world: World, link: Link, opts: NetClientOptions = {}): NetClient {
  const target = opts.targetBuffer ?? 2;
  let player: string | null = null;
  let ready = false;
  let rejected: NetClient['rejected'] = null;
  let latest: { tick: number; ack: number; buffer: number; state: NetState } | null = null;
  const history = new Map<number, Record<string, InputValue>>();
  const pending: Array<[string, InputValue | 'press']> = [];
  const stats = { snapshots: 0, resimTicks: 0, lead: 0, buffer: 0 };
  link.send({ t: 'hello', protocol: PROTOCOL, version: opts.version ?? '' });

  const stepOnce = () => {
    const tick = world.frame;
    for (const [action, value] of pending.splice(0)) value === 'press' ? world.input.press(action, player!) : world.input.set(action, value, player!);
    world.step(1);
    const values = world.input.sampled(player!);
    history.set(tick, values);
    link.send({ t: 'input', tick, values });
  };

  const reconcile = (snap: NonNullable<typeof latest>) => {
    const now = world.frame;
    const live = world.input.live(player!); // teclas apertadas desde o último tick: não podem se perder na re-simulação
    world.restoreNetState(snap.state, { keepLiveInput: [player!] });
    for (const t of [...history.keys()]) if (t < snap.tick - 1) history.delete(t); // o servidor já tem esses
    for (let t = snap.tick; t < now; t++) {
      // O input do tick inteiro, do zero: ação que não estava na amostra é neutra (não herda o que está apertado agora).
      world.input.restoreLive({ values: history.get(t) ?? {}, taps: [] }, player!);
      world.step(1);
      stats.resimTicks++;
    }
    world.input.restoreLive(live, player!);
  };

  return {
    tick() {
      if (rejected) return;
      for (const raw of link.receive()) {
        const m = raw as ServerMessage;
        if (m.t === 'welcome') { player = m.player; world.localPlayer = m.player; }
        else if (m.t === 'reject') rejected = { code: m.code, message: m.message };
        else if (m.t === 'snapshot' && (!latest || m.tick > latest.tick)) { latest = m; stats.snapshots++; }
      }
      if (rejected || !player) return;
      if (!ready) {
        if (!latest) return;
        // Primeiro estado: entra no tick do servidor e já corre à frente o bastante para o input chegar a tempo.
        world.restoreNetState(latest.state);
        ready = true;
        for (let i = 0; i < target + 1; i++) stepOnce();
        stats.lead = world.frame - latest.tick;
        latest = null;
        return;
      }
      let steps = 1;
      if (latest) {
        stats.buffer = latest.buffer;
        reconcile(latest);
        // Adiantamento: fila do servidor curta = input chegando tarde → avança 2; longa = à frente demais → espera um tick.
        if (latest.buffer < target - 1) steps = 2;
        else if (latest.buffer > target + 2) steps = 0;
        stats.lead = world.frame - latest.tick;
        latest = null;
      }
      for (let i = 0; i < steps; i++) stepOnce();
    },
    input: {
      set: (action, value) => { if (player) world.input.set(action, value, player); else pending.push([action, value]); },
      press: (action) => { if (player) world.input.press(action, player); else pending.push([action, 'press']); },
    },
    get player() { return player; },
    get ready() { return ready; },
    get rejected() { return rejected; },
    stats,
  };
}
