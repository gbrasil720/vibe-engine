import { PostEffect, defineSystem } from '@vibe-engine/core';
import { Shockwave } from '../components/shockwave.component.ts';

/** Expande a onda de choque (uniform `progress` de 0 a 1) e tira a entidade no fim. Roda também no hit-stop (stage update). */
export const ShockwaveFade = defineSystem('effects.shockwave', {
  query: [Shockwave, PostEffect],
  update({ entities, world }) {
    for (const e of entities) {
      const s = e.write(Shockwave);
      s.tick++;
      e.write(PostEffect).uniforms.progress = Math.min(1, s.tick / s.duration);
      if (s.tick >= s.duration) world.despawn(e.id);
    }
  },
});
