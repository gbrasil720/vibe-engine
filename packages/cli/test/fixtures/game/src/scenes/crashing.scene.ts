import { defineScene, defineSystem } from '@vibe-engine/core';

const Boom = defineSystem('test.boom', {
  update({ time }) {
    if (time.tick === 3) throw new Error('kaboom'); // linha 5: o teste confere o source
  },
});

export default defineScene({ systems: [Boom] });
