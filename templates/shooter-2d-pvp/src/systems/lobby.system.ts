import { UiButton, UiClicked, UiText, defineListener, defineSystem } from '@vibe-engine/core';
import { NetFailed, NetJoinRoom, NetListRooms, NetRoomsListed, type RoomInfo } from '@vibe-engine/net';
import { roomButton } from '../ui/lobby.ui.ts';

/** Pede a lista de salas ao abrir e a cada 2 s (a resposta chega como `NetRoomsListed`). */
export const LobbyRefresh = defineSystem('lobby.refresh', {
  stage: 'update',
  every: { seconds: 2 },
  update({ emit }) { emit(NetListRooms, {}); },
});

/** Lista recebida: um botão por sala aberta (`lobby/rooms/<id>`), com jogadores e regras. */
export const LobbyRooms = defineListener('lobby.rooms', (on) => {
  on(NetRoomsListed, ({ rooms }, { world }) => {
    // Atualiza os botões que já existem (despawn + spawn do mesmo id no mesmo passo colidiria), cria os novos, tira os de salas fechadas.
    const ids = new Set(rooms.map((r) => `lobby/rooms/${r.id}`));
    for (const e of world.query()) if (e.id.startsWith('lobby/rooms/') && !ids.has(e.id)) world.despawn(e.id);
    for (const r of rooms) {
      const id = `lobby/rooms/${r.id}`;
      const button = { label: describe(r), disabled: r.players >= r.maxPlayers };
      if (world.exists(id)) Object.assign(world.entity(id).write(UiButton), button);
      else world.spawn(id, roomButton(button));
    }
    world.entity('lobby/status').write(UiText).text = rooms.length ? `${rooms.length} sala${rooms.length > 1 ? 's' : ''} aberta${rooms.length > 1 ? 's' : ''}` : 'nenhuma sala aberta';
  });
  on(NetFailed, ({ message }, { world }) => { world.entity('lobby/status').write(UiText).text = `não deu: ${message}`; });
});

function describe(r: RoomInfo): string {
  const rules = r.rules as { killLimit: number; lowGravity: boolean };
  return `${r.name}  ·  ${r.players}/${r.maxPlayers}  ·  ${rules.killLimit} abates${rules.lowGravity ? ', gravidade baixa' : ''}`;
}

/** Botões → pedidos de entrada (o runtime de rede atende e a cena da sala abre). */
export const LobbyActions = defineSystem('lobby.actions', {
  stage: 'update',
  reads: [UiClicked],
  update({ events, emit }) {
    for (const { entity } of events.read(UiClicked)) {
      if (entity === 'lobby/quick') emit(NetJoinRoom, { type: 'arena' });
      else if (entity === 'lobby/classic') emit(NetJoinRoom, { create: { type: 'arena', name: 'Clássica', rules: { killLimit: 10 } } });
      else if (entity === 'lobby/blitz') emit(NetJoinRoom, { create: { type: 'arena', name: 'Rápida', rules: { killLimit: 3, lowGravity: true, respawnSeconds: 1 } } });
      else if (entity.startsWith('lobby/rooms/')) emit(NetJoinRoom, { room: entity.slice('lobby/rooms/'.length) });
    }
  },
});
