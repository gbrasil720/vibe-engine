/**
 * Servidor autoritativo (RFC-004): um World headless roda a cena; cada jogador
 * só manda input. Input chega marcado com o tick do cliente e é aplicado quando
 * o servidor chega nesse tick. A cada `snapshotEvery` ticks, todos recebem o
 * estado oficial. Não importa transporte: recebe `Link`s.
 */
import type { InputValue, NetState, World } from '@vibe-engine/core';
import { diffState, type NetDelta } from './delta.ts';

/** Quantos ticks de snapshots o servidor guarda como base de diferença (~2 s a 60 Hz). */
const HISTORY_TICKS = 120;
import { PROTOCOL, prefixed, type ClientMessage, type Link, type ServerMessage } from './protocol.ts';
import { NetPlayerAway, NetPlayerBack, NetPlayerJoined, NetPlayerLeft } from './events.ts';

export interface NetServerOptions {
  /** Ticks entre snapshots. Padrão 3 (20/s a 60 Hz). */
  snapshotEvery?: number;
  maxPlayers?: number;
  /** Versão do jogo: cliente diferente é recusado com erro claro. */
  version?: string;
  /** Ticks que um jogador que caiu continua na sala esperando voltar com o token. Padrão 600 (10 s a 60 Hz). */
  reconnectGraceTicks?: number;
  /** O cliente pediu para sair da sala: a conexão volta para quem a deu (o lobby). */
  onRelease?: (link: Link) => void;
}

interface Connection {
  link: Link;
  player: string | null;
  queue: Array<{ tick: number; values: Record<string, InputValue> }>;
  ack: number;
  latest: number;
  /** Último snapshot que o cliente confirmou ter inteiro. */
  snap: number;
}

export interface NetServer {
  connect(link: Link): void;
  /** Um tick: lê mensagens, aplica inputs do tick, roda a simulação, manda snapshot. */
  tick(): void;
  /** Jogadores na sala, inclusive os que caíram e ainda podem voltar (a vaga é deles). */
  readonly players: string[];
  /** Os que caíram e estão no tempo de tolerância. */
  readonly away: string[];
  /** `full` / `deltas`: snapshots mandados inteiros ou por diferença. */
  readonly stats: { lateInputs: number; snapshots: number; full: number; deltas: number };
}

export function createNetServer(world: World, opts: NetServerOptions = {}): NetServer {
  const every = opts.snapshotEvery ?? 3;
  const conns: Connection[] = [];
  const stats = { lateInputs: 0, snapshots: 0, full: 0, deltas: 0 };
  const history = new Map<number, NetState>();
  let next = 1;
  let lastSnapshot = 0;
  const tokens = new Map<string, string>(); // jogador → token
  const away = new Map<string, number>(); // jogador → tick em que perde a vaga
  const grace = opts.reconnectGraceTicks ?? 600;
  const token = () => globalThis.crypto.randomUUID();
  const send = (c: Connection, m: ServerMessage) => c.link.send(m);

  function read(c: Connection) {
    for (const raw of c.link.receive()) {
      const m = raw as ClientMessage;
      if (m.t === 'hello') {
        if (c.player) continue;
        if (m.protocol !== PROTOCOL || (opts.version && m.version !== opts.version)) {
          send(c, { t: 'reject', code: 'version-mismatch', message: `server runs version ${opts.version ?? '?'} (protocol ${PROTOCOL}), client sent ${m.version} (protocol ${m.protocol}); reload the page to update` });
          c.link.close();
          continue;
        }
        const back = m.token ? [...tokens].find(([p, tk]) => tk === m.token && away.has(p))?.[0] : undefined;
        if (back) {
          // Voltou a tempo: mesmo id, mesmo lutador, mesmo placar.
          away.delete(back);
          c.player = back;
          send(c, { t: 'welcome', player: back, tick: world.frame, tickRate: world.tickRate, token: tokens.get(back)!, rejoined: true });
          world.inject(NetPlayerBack, { player: back });
          continue;
        }
        if (m.token) {
          // Token de uma vaga que já expirou: volta para o lobby (a conexão continua) em vez de virar outro jogador.
          send(c, { t: 'reject', code: 'rejoin-expired', message: 'your seat in this room expired; pick a room again' });
          conns.splice(conns.indexOf(c), 1);
          const rest = c.link.receive();
          if (opts.onRelease) opts.onRelease(rest.length ? prefixed(c.link, rest) : c.link); else c.link.close();
          return;
        }
        if (conns.filter((x) => x.player).length + away.size >= (opts.maxPlayers ?? 8)) {
          send(c, { t: 'reject', code: 'room-full', message: `room is full (${opts.maxPlayers ?? 8} players)` });
          c.link.close();
          continue;
        }
        c.player = `p${next++}`;
        tokens.set(c.player, token());
        send(c, { t: 'welcome', player: c.player, tick: world.frame, tickRate: world.tickRate, token: tokens.get(c.player)!, rejoined: false });
        world.inject(NetPlayerJoined, { player: c.player });
      } else if (m.t === 'leave' && c.player) {
        // Saiu de propósito: vaga liberada na hora; a conexão volta para o lobby.
        world.inject(NetPlayerLeft, { player: c.player });
        tokens.delete(c.player);
        conns.splice(conns.indexOf(c), 1);
        const rest = c.link.receive();
        opts.onRelease?.(rest.length ? prefixed(c.link, rest) : c.link);
        return;
      } else if (m.t === 'input' && c.player && Number.isInteger(m.tick)) {
        c.queue.push({ tick: m.tick, values: m.values });
        if (typeof m.snap === 'number') c.snap = m.snap;
        c.latest = Math.max(c.latest, m.tick);
      }
    }
  }

  /** Inputs com tick ≤ agora: o último valor vence; botão apertado em algum deles vira `press` (não perde o tiro). */
  function apply(c: Connection) {
    const due = c.queue.filter((q) => q.tick <= world.frame).sort((a, b) => a.tick - b.tick);
    if (!due.length) return;
    c.queue = c.queue.filter((q) => q.tick > world.frame);
    if (due.length > 1 || due[0]!.tick < world.frame) stats.lateInputs += due.filter((q) => q.tick < world.frame).length;
    const last = due.at(-1)!.values;
    for (const [action, value] of Object.entries(last)) {
      try {
        if (value === false && due.some((q) => q.values[action] === true)) world.input.press(action, c.player!);
        else world.input.set(action, value, c.player!); // o buffer valida e recorta: cliente não manda valor impossível
      } catch { /* ação desconhecida ou valor inválido: ignora a ação, não derruba a sala */ }
    }
    c.ack = Math.max(c.ack, due.at(-1)!.tick);
  }

  return {
    connect(link) {
      conns.push({ link, player: null, queue: [], ack: -1, latest: -1, snap: -1 });
    },
    tick() {
      for (const c of [...conns]) {
        if (c.link.closed) {
          conns.splice(conns.indexOf(c), 1);
          if (c.player) {
            // Caiu: fica na sala parado (input zerado) esperando voltar com o token.
            away.set(c.player, world.frame + grace);
            world.input.restoreLive({ values: {}, taps: [] }, c.player);
            world.inject(NetPlayerAway, { player: c.player });
          }
          continue;
        }
        read(c);
      }
      for (const [p, until] of [...away]) if (world.frame >= until) { away.delete(p); tokens.delete(p); world.inject(NetPlayerLeft, { player: p }); }
      for (const c of conns) if (c.player) apply(c);
      world.step(1);
      if (world.frame % every === 0) {
        const state = world.netState();
        // Eventos do intervalo (menos os internos da física e dos resources): o cliente toca o som do tiro dos outros.
        const events = world.observe({ entityIds: [], sinceFrame: lastSnapshot }).events
          .filter((e) => !e.name.startsWith('physics.') && e.name !== 'resource.op')
          .map(({ frame, name, payload }) => ({ frame, name, payload }));
        lastSnapshot = world.frame;
        stats.snapshots++;
        history.set(world.frame, state);
        for (const t of history.keys()) if (t < world.frame - HISTORY_TICKS) history.delete(t);
        // Diferença contra o último snapshot que cada cliente confirmou (calculada uma vez por base); sem base, o estado completo.
        const deltas = new Map<number, NetDelta>();
        for (const c of conns) {
          if (!c.player) continue;
          const base = history.get(c.snap);
          const head = { t: 'snapshot' as const, tick: world.frame, ack: c.ack, buffer: c.latest - world.frame, events };
          if (!base || c.snap >= world.frame) { send(c, { ...head, state }); stats.full++; continue; }
          if (!deltas.has(c.snap)) deltas.set(c.snap, diffState(c.snap, base, state));
          send(c, { ...head, delta: deltas.get(c.snap)! });
          stats.deltas++;
        }
      }
    },
    get players() { return [...conns.filter((c) => c.player).map((c) => c.player!), ...away.keys()]; },
    get away() { return [...away.keys()]; },
    stats,
  };
}
