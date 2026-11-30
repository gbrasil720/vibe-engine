import { defineComponent, t } from '@vibe-engine/core';

export const Player = defineComponent('Player', {
  speed: t.number({ default: 6, unit: 'm/s' }),
  accel: t.number({ default: 40, unit: 'm/s²' }),
  airAccel: t.number({ default: 20, unit: 'm/s²' }),
  jump: t.number({ default: 8, unit: 'm/s' }),
  coyoteTicks: t.int({ default: 6 }),
  bufferTicks: t.int({ default: 6 }),
  coyote: t.int({ min: 0 }),
  buffer: t.int({ min: 0 }),
  yaw: t.number({ doc: 'para onde olha (rad), segue a direção do movimento' }),
  coins: t.int({ min: 0 }),
  lives: t.int({ default: 3, min: 0 }),
  spawn: t.vec3(),
});
