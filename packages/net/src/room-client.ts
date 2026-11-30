/**
 * Cliente com lobby: antes de entrar, o jogo roda a cena de lobby local e pede
 * coisas por eventos (`NetListRooms`, `NetJoinRoom`); as respostas voltam como
 * eventos (`NetRoomsListed`, `NetFailed`). Ao entrar, abre a cena da sala com os
 * mesmos params do servidor e vira um `NetClient` (predição + reconciliação),
 * que emite `NetJoined` no primeiro tick.
 */
import { createEventFeed, type World } from '@vibe-engine/core';
import { PROTOCOL, prefixed, type Link, type ServerMessage } from './protocol.ts';
import { createNetClient, type NetClient, type NetClientOptions } from './client.ts';
import { NetFailed, NetJoinRoom, NetJoined, NetListRooms, NetRoomsListed } from './room.ts';

export interface RoomClient {
  /** Um passo do relógio fixo: lobby (cena local) ou sala (`NetClient.tick`). */
  tick(): void;
  readonly phase: 'lobby' | 'joining' | 'room';
  readonly net: NetClient | null;
  /** Pedidos diretos (o mesmo que emitir os eventos). */
  listRooms(): void;
  join(request: { room?: string; type?: string; create?: { type: string; name?: string; rules?: Record<string, unknown> } }): void;
}

export function createRoomClient(world: World, link: Link, opts: NetClientOptions & { autoJoin?: { type?: string } } = {}): RoomClient {
  let phase: RoomClient['phase'] = 'lobby';
  let net: NetClient | null = null;
  let joinedRoom: Extract<ServerMessage, { t: 'joined' }> | null = null;
  let announced = false;
  const feed = createEventFeed();
  const version = opts.version ?? '';
  const listRooms = () => link.send({ t: 'rooms' });
  const join: RoomClient['join'] = (r) => { if (phase === 'lobby') link.send({ t: 'join', protocol: PROTOCOL, version, ...r }); };
  if (opts.autoJoin) join(opts.autoJoin);

  return {
    tick() {
      if (phase === 'room') {
        net!.tick();
        if (!announced && net!.player) { announced = true; world.inject(NetJoined, { room: joinedRoom!.room, player: net!.player }); }
        return;
      }
      if (phase === 'joining') return;
      const msgs = link.receive();
      for (let i = 0; i < msgs.length; i++) {
        const m = msgs[i] as ServerMessage;
        if (m.t === 'rooms') world.inject(NetRoomsListed, { rooms: m.rooms, types: m.types });
        else if (m.t === 'reject') world.inject(NetFailed, { code: m.code, message: m.message });
        else if (m.t === 'joined') {
          phase = 'joining';
          joinedRoom = m;
          const rest = msgs.slice(i + 1);
          // Mesma cena e params que o servidor usou: setup igual dos dois lados.
          void world.start(m.scene, m.params).then(() => {
            net = createNetClient(world, prefixed(link, rest), opts);
            phase = 'room';
          }, (err: Error) => { phase = 'lobby'; world.inject(NetFailed, { code: 'room-failed', message: err.message }); });
          return;
        }
      }
      world.step(1);
      for (const e of feed(world)) {
        if (e.name === NetListRooms.id) listRooms();
        else if (e.name === NetJoinRoom.id) join(e.payload as Parameters<RoomClient['join']>[0]);
      }
    },
    get phase() { return phase; },
    get net() { return net; },
    listRooms,
    join,
  };
}
