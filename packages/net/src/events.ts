/** Eventos de rede que o jogo escuta (código shared: roda no servidor; o cliente recebe o resultado no snapshot). */
import { defineEvent } from '@vibe-engine/core';

export const NetPlayerJoined = defineEvent<{ player: string }>('net.player-joined');
export const NetPlayerLeft = defineEvent<{ player: string }>('net.player-left');
