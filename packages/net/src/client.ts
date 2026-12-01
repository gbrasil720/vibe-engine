/**
 * Cliente com predição e reconciliação (RFC-004). O cliente roda o mesmo jogo à
 * frente do servidor: aplica o próprio input na hora (sem esperar a rede), manda
 * o input marcado com o tick, e a cada snapshot volta ao estado oficial e
 * re-simula os ticks que o servidor ainda não viu com o input que guardou. Os
 * outros jogadores seguem o último input conhecido até o próximo snapshot.
 */
import type { HitClaim, InputValue, NetState, Vec3, World } from '@vibe-engine/core';
import { positions } from './positions.ts';
import { PROTOCOL, type Link, type RemoteEvent, type ServerMessage } from './protocol.ts';
import { applyDelta } from './delta.ts';

export interface NetClientOptions {
  version?: string;
  /** Token de um welcome anterior: volta como o mesmo jogador (reconexão). */
  token?: string;
  /** Correção maior que isto (px no 2D, m no 3D) é teletransporte (respawn) e não desliza. Padrão 48 px / 2 m. */
  smoothMax?: { px?: number; m?: number };
  /** Ticks de input que o cliente tenta manter na fila do servidor. Padrão 2. */
  targetBuffer?: number;
}

export interface NetClient {
  /** Um passo do relógio fixo: troca mensagens, reconcilia e avança 0, 1 ou 2 ticks (ajuste fino do adiantamento). */
  tick(): void;
  /** Input do jogador deste cliente (teclado/gamepad/agente escrevem aqui). */
  readonly input: { set(action: string, value: InputValue): void; press(action: string): void };
  readonly player: string | null;
  /** Para voltar como o mesmo jogador se a conexão cair. */
  readonly token: string;
  readonly ready: boolean;
  readonly rejected: { code: string; message: string } | null;
  /** `corrections`: quantas vezes uma entidade foi corrigida pelo servidor (com deslocamento visual). */
  readonly stats: { snapshots: number; resimTicks: number; lead: number; buffer: number; corrections: number };
}

export function createNetClient(world: World, link: Link, opts: NetClientOptions = {}): NetClient {
  const target = opts.targetBuffer ?? 2;
  let player: string | null = null;
  let ready = false;
  let rejected: NetClient['rejected'] = null;
  let latest: { tick: number; ack: number; buffer: number; state: NetState } | null = null;
  const states = new Map<number, NetState>(); // snapshots inteiros recebidos: bases para as diferenças
  let snapAck = -1;
  const pendingEvents: RemoteEvent[] = [];
  const history = new Map<number, Record<string, InputValue>>();
  const pending: Array<[string, InputValue | 'press']> = [];
  const stats = { snapshots: 0, resimTicks: 0, lead: 0, buffer: 0, corrections: 0 };
  let token = opts.token ?? '';
  link.send({ t: 'hello', protocol: PROTOCOL, version: opts.version ?? '', ...(opts.token ? { token: opts.token } : {}) });

  // Lag compensation: o que o jogador local acertou em cada tick (por consulta, em ordem) vai junto do input.
  // Na re-simulação, a mesma consulta repete o que ele viu (os alvos onde estavam na tela dele).
  const claims = new Map<number, HitClaim[][]>();
  let resimulating = false;
  let calls = { frame: -1, n: 0 };
  world.hitAuthority = {
    resolve(w, by, query) {
      if (by !== player) return query(new Map());
      if (calls.frame !== w.frame) calls = { frame: w.frame, n: 0 };
      const i = calls.n++;
      const list = claims.get(w.frame) ?? [];
      if (resimulating) return query(new Map((list[i] ?? []).map((c): [string, Vec3] => [c.entity, c.at])));
      const hits = query(new Map());
      list[i] = hits.map((h) => ({ entity: h.entity, at: { x: h.at.x, y: h.at.y, z: h.at.z } }));
      claims.set(w.frame, list);
      return hits;
    },
  };
  const step = () => { calls = { frame: -1, n: 0 }; world.step(1); };

  const stepOnce = () => {
    const tick = world.frame;
    for (const [action, value] of pending.splice(0)) value === 'press' ? world.input.press(action, player!) : world.input.set(action, value, player!);
    step();
    const values = world.input.sampled(player!);
    history.set(tick, values);
    const hits = claims.get(tick);
    link.send({ t: 'input', tick, values, snap: snapAck, ...(hits?.length ? { hits } : {}) });
  };

  // Posições antes e depois da reconciliação: a diferença vira deslocamento visual que some em ~0,1 s.
  const smooth = (before: ReturnType<typeof positions>) => {
    for (const [id, now] of positions(world)) {
      const was = before.get(id);
      if (!was) continue;
      const d = { x: was.x - now.x, y: was.y - now.y, z: was.z - now.z };
      const len = Math.hypot(d.x, d.y, d.z);
      if (len < (now.m ? 0.001 : 0.05) || len > (now.m ? opts.smoothMax?.m ?? 2 : opts.smoothMax?.px ?? 48)) continue;
      const o = world.visualOffsets.get(id) ?? { x: 0, y: 0, z: 0 };
      world.visualOffsets.set(id, { x: o.x + d.x, y: o.y + d.y, z: o.z + d.z });
      stats.corrections++;
    }
  };

  const reconcile = (snap: NonNullable<typeof latest>) => {
    const now = world.frame;
    const before = positions(world);
    const live = world.input.live(player!); // teclas apertadas desde o último tick: não podem se perder na re-simulação
    world.restoreNetState(snap.state, { keepLiveInput: [player!] });
    for (const t of [...history.keys()]) if (t < snap.tick - 1) { history.delete(t); claims.delete(t); } // o servidor já tem esses
    resimulating = true;
    try {
      for (let t = snap.tick; t < now; t++) {
        // O input do tick inteiro, do zero: ação que não estava na amostra é neutra (não herda o que está apertado agora).
        world.input.restoreLive({ values: history.get(t) ?? {}, taps: [] }, player!);
        step();
        stats.resimTicks++;
      }
    } finally { resimulating = false; }
    world.input.restoreLive(live, player!);
    smooth(before);
    world.addRemoteEvents(pendingEvents.splice(0));
  };

  return {
    tick() {
      if (rejected) return;
      for (const raw of link.receive()) {
        const m = raw as ServerMessage;
        if (m.t === 'welcome') { player = m.player; token = m.token; world.localPlayer = m.player; }
        else if (m.t === 'reject') rejected = { code: m.code, message: m.message };
        else if (m.t === 'snapshot') {
          pendingEvents.push(...(m.events ?? [])); // de todo snapshot, mesmo os que vamos pular
          // Estado inteiro: veio completo ou é a base confirmada + a diferença.
          let state = m.state;
          if (!state && m.delta) {
            const base = states.get(m.delta.base);
            if (!base) { snapAck = -1; continue; } // sem a base: pede o completo
            state = applyDelta(base, m.delta);
          }
          if (!state) continue;
          states.set(m.tick, state);
          snapAck = Math.max(snapAck, m.tick);
          for (const t of states.keys()) if (t < m.tick - 180) states.delete(t);
          if (!latest || m.tick > latest.tick) { latest = { tick: m.tick, ack: m.ack, buffer: m.buffer, state }; stats.snapshots++; }
        }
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
      // Correção visual some em ~0,1 s (×0,82 por tick a 60 Hz), com ou sem tela: a mira (raycast com `by`) usa a posição da tela.
      for (const [id, o] of world.visualOffsets) { o.x *= 0.82; o.y *= 0.82; o.z *= 0.82; if (Math.abs(o.x) + Math.abs(o.y) + Math.abs(o.z) < 0.01) world.visualOffsets.delete(id); }
    },
    input: {
      set: (action, value) => { if (player) world.input.set(action, value, player); else pending.push([action, value]); },
      press: (action) => { if (player) world.input.press(action, player); else pending.push([action, 'press']); },
    },
    get player() { return player; },
    get token() { return token; },
    get ready() { return ready; },
    get rejected() { return rejected; },
    stats,
  };
}
