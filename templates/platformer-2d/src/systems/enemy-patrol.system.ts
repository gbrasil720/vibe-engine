import { defineSystem } from '@vibe-engine/core';
import { RigidBody2D, Sprite, SpriteShader, Transform2D } from '@vibe-engine/2d';
import { Enemy } from '../components/enemy.component.ts';

/** Anda até a borda do trecho e volta. */
export const EnemyPatrol = defineSystem('enemy.patrol', {
  query: [Enemy, Transform2D, RigidBody2D, Sprite],
  optional: [SpriteShader],
  update({ entities }) {
    for (const e of entities) {
      const en = e.write(Enemy);
      const x = e.read(Transform2D).x;
      if (x <= en.left) en.dir = 1;
      if (x >= en.right) en.dir = -1;
      // Empurrão do tiro, sem sair do trecho de patrulha (inimigo cinemático não cai da borda).
      if ((x <= en.left && en.knock < 0) || (x >= en.right && en.knock > 0)) en.knock = 0;
      en.knock *= 0.82;
      if (Math.abs(en.knock) < 1) en.knock = 0;
      e.write(RigidBody2D).velocity.x = en.dir * en.speed + en.knock;
      const sprite = e.write(Sprite);
      sprite.flipX = en.dir > 0;
      if (en.flash > 0) en.flash--;
      // Clarão branco ao levar tiro (shader `flash`), apagando em 12 ticks.
      if (e.has(SpriteShader)) e.write(SpriteShader).uniforms.amount = en.flash / 12;
      else sprite.alpha = en.flash > 0 && en.flash % 4 < 2 ? 0.3 : 1;
    }
  },
});
