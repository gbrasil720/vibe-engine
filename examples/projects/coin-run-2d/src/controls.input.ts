/**
 * CONCEITUAL. Ações abstratas: o jogo nunca lê "tecla W", lê "jump".
 * O mesmo nome é usado por teclado, gamepad, toque e por agentes/testes
 * (`send_input { action: 'jump' }`).
 */
import { defineInput } from '@vibe-engine/engine';

export default defineInput({
  move: {
    type: 'axis', // -1..1
    keyboard: { negative: ['ArrowLeft', 'KeyA'], positive: ['ArrowRight', 'KeyD'] },
    gamepad: { stick: 'left.x', deadzone: 0.2 },
  },
  jump: {
    type: 'button',
    keyboard: ['Space', 'ArrowUp', 'KeyW'],
    gamepad: ['south'],
  },
  pause: {
    type: 'button',
    keyboard: ['Escape'],
    gamepad: ['start'],
  },
});
