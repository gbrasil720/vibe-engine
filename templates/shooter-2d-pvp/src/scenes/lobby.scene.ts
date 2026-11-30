import { defineScene } from '@vibe-engine/core';
import { LobbyActions, LobbyRefresh, LobbyRooms } from '../systems/lobby.system.ts';
import { lobbyPanel } from '../ui/lobby.ui.ts';

/** Cena inicial no browser: local (não vai para a rede). Escolher uma sala abre a cena `arena` com as regras dela. */
export default defineScene({
  systems: [LobbyRefresh, LobbyActions],
  listeners: [LobbyRooms],
  music: 'audio/music-theme',
  setup({ spawn }) { spawn('lobby', lobbyPanel()); },
});
