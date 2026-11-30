import { defineComponent, t } from '@vibe-engine/core';

/**
 * Animação por troca de `Sprite.asset` a cada N ticks. Simples de propósito:
 * spritesheet com clipes nomeados chega com a #60.
 */
export const Flipbook = defineComponent('Flipbook', {
  frames: t.array(t.asset('image')),
  ticksPerFrame: t.int({ default: 10, min: 1 }),
});
