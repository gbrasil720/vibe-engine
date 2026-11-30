import { defineInput } from '@vibe-engine/core';

export default defineInput({
  // [x, y] do teclado: y negativo = W (para frente, +z no mundo).
  move: { type: 'vector2', keyboard: { up: ['KeyW', 'ArrowUp'], down: ['KeyS', 'ArrowDown'], left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'] } },
  jump: { type: 'button', keyboard: ['Space'] },
});
