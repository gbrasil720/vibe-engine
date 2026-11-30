import { defineSystem } from '@vibe-engine/core';
import { Sprite } from '@vibe-engine/2d';
import { Flipbook } from '../components/flipbook.component.ts';

export const FlipbookAnimation = defineSystem('animation.flipbook', {
  stage: 'update',
  query: [Flipbook, Sprite],
  update({ entities, time }) {
    for (const e of entities) {
      const f = e.read(Flipbook);
      const frame = f.frames[Math.floor(time.tick / f.ticksPerFrame) % f.frames.length];
      if (frame && e.read(Sprite).asset !== frame) e.write(Sprite).asset = frame;
    }
  },
});
