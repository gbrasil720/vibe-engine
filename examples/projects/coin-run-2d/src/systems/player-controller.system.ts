/**
 * CONCEITUAL. Movimento do jogador com coyote time e jump buffer.
 *
 * Um system declara o que lê (`query`) e em que fase roda (`stage`).
 * A engine chama `update` uma vez por tick fixo, sempre na mesma ordem.
 */
import { defineSystem } from '@vibe-engine/engine';
import { RigidBody2D, Grounded, Sprite } from '@vibe-engine/engine/2d';
import { Player } from '../components/player.component.ts';
import { PlayerJumped } from '../events/gameplay.events.ts';

export const PlayerController = defineSystem({
  id: 'player.controller',
  stage: 'fixedUpdate', // antes da física; 'postPhysics' roda depois
  query: [Player, RigidBody2D, Sprite],
  optional: [Grounded], // a física adiciona/remove Grounded

  update({ entities, input, emit }) {
    const move = input.axis('move');
    const jumpPressed = input.pressed('jump'); // true só no tick em que apertou

    for (const e of entities) {
      const p = e.write(Player); // write = mutável + registrado no trace
      const body = e.write(RigidBody2D);
      const grounded = e.has(Grounded);

      p.framesSinceGrounded = grounded ? 0 : p.framesSinceGrounded + 1;
      p.framesSinceJumpPressed = jumpPressed ? 0 : p.framesSinceJumpPressed + 1;

      body.velocity.x = move * p.speed;
      if (move !== 0) p.facing = move < 0 ? 'left' : 'right';

      const canJump = p.framesSinceGrounded <= p.coyoteFrames;
      const wantsJump = p.framesSinceJumpPressed <= p.jumpBufferFrames;
      if (canJump && wantsJump) {
        body.velocity.y = -p.jumpSpeed;
        p.framesSinceGrounded = p.coyoteFrames + 1; // consome o coyote
        p.framesSinceJumpPressed = 999; // consome o buffer
        emit(PlayerJumped, { fromGround: grounded });
      }

      // Pulo variável: soltar o botão cedo corta a subida.
      if (input.released('jump') && body.velocity.y < 0) body.velocity.y *= 0.5;

      if (p.invulnerableFrames > 0) p.invulnerableFrames--;

      const sprite = e.write(Sprite);
      sprite.flipX = p.facing === 'left';
      sprite.animation = !grounded ? 'jump' : move !== 0 ? 'run' : 'idle';
      sprite.alpha = p.invulnerableFrames % 8 < 4 ? 1 : 0.3; // pisca quando invulnerável
    }
  },
});
