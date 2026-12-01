import { defineInput } from '@vibe-engine/core';

export default defineInput({
  move: { type: 'axis', keyboard: { negative: ['ArrowLeft', 'KeyA'], positive: ['ArrowRight', 'KeyD'] } },
  jump: { type: 'button', keyboard: ['Space', 'ArrowUp', 'KeyW'] },
  // Mira do lutador deste jogador até o mouse (`{local}` vira o id do jogador, ex.: fighter-p2).
  aim: { type: 'vector2', pointer: { from: 'fighter-{local}' } },
  fire: { type: 'button', keyboard: ['KeyJ'], mouse: ['left'] },
  // Troca pistola (bala) ↔ rifle (tiro instantâneo). Faca: golpe curto na direção da mira.
  swap: { type: 'button', keyboard: ['KeyQ'] },
  knife: { type: 'button', keyboard: ['KeyK'], mouse: ['right'] },
  // Sair da sala e voltar ao lobby. `local`: não vai para a rede nem para o replay.
  leave: { type: 'button', keyboard: ['Escape'], local: true },
});
