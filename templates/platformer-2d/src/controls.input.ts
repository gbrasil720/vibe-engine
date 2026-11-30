import { defineInput } from '@vibe-engine/core';

export default defineInput({
  move: { type: 'axis', keyboard: { negative: ['ArrowLeft', 'KeyA'], positive: ['ArrowRight', 'KeyD'] } },
  jump: { type: 'button', keyboard: ['Space', 'ArrowUp', 'KeyW'] },
  // Direção da mira, do player até o mouse. Testes e agentes escrevem direto: input.set('aim', [1, 0]).
  aim: { type: 'vector2', pointer: { from: 'player' } },
  fire: { type: 'button', keyboard: ['KeyJ'], mouse: ['left'] },
  pause: { type: 'button', keyboard: ['Escape', 'KeyP'] },
});
