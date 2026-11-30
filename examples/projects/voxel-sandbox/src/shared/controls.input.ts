/**
 * CONCEITUAL. Shared: o servidor só aceita estas ações.
 * `look` é local (mouse); o cliente converte em `yaw`/`pitch`, que vão pela rede.
 */
import { defineInput } from '@vibe-engine/engine';

export default defineInput({
  move: { type: 'vector2', keyboard: { up: 'KeyW', down: 'KeyS', left: 'KeyA', right: 'KeyD' }, gamepad: { stick: 'left' } },
  look: { type: 'vector2', mouse: 'delta', pointerLock: true, gamepad: { stick: 'right', scale: 8 }, local: true },
  yaw: { type: 'number', derived: true },
  pitch: { type: 'number', derived: true, min: -1.55, max: 1.55 }, // servidor recorta valores fora da faixa
  jump: { type: 'button', keyboard: ['Space'], gamepad: ['south'] },
  break: { type: 'button', mouse: ['left'], gamepad: ['rightTrigger'] },
  place: { type: 'button', mouse: ['right'], gamepad: ['leftTrigger'] },
  hotbar: { type: 'number', min: 0, max: 8, keyboard: { Digit1: 0, Digit2: 1, Digit3: 2, Digit4: 3, Digit5: 4, Digit6: 5, Digit7: 6, Digit8: 7, Digit9: 8 } },
  hotbarScroll: { type: 'axis', mouse: 'wheel', gamepad: { buttons: { negative: 'leftShoulder', positive: 'rightShoulder' } } },
  debug: { type: 'button', keyboard: ['F3'], local: true },
  menu: { type: 'button', keyboard: ['Escape'], gamepad: ['start'], local: true },
});
