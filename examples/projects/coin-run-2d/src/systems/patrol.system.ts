/** CONCEITUAL. Inimigo anda de um lado para o outro entre fromX e toX. */
import { defineSystem } from '@vibe-engine/engine';
import { Transform2D, RigidBody2D, Sprite } from '@vibe-engine/engine/2d';
import { Patrol } from '../components/patrol.component.ts';

export const PatrolSystem = defineSystem({
  id: 'enemy.patrol',
  stage: 'fixedUpdate',
  query: [Patrol, Transform2D, RigidBody2D],

  update({ entities }) {
    for (const e of entities) {
      const patrol = e.write(Patrol);
      const { x } = e.read(Transform2D); // read = somente leitura
      if (x <= patrol.fromX) patrol.direction = 1;
      if (x >= patrol.toX) patrol.direction = -1;
      e.write(RigidBody2D).velocity.x = patrol.direction * patrol.speed;
      if (e.has(Sprite)) e.write(Sprite).flipX = patrol.direction < 0;
    }
  },
});
