/**
 * CONCEITUAL. Reage a contatos de física: moeda, dano e chegada.
 *
 * Lê os eventos de colisão do tick (`events.read`) e emite eventos de jogo.
 * Som e partícula NÃO ficam aqui: ver src/listeners/*.listener.ts.
 */
import { defineSystem } from '@vibe-engine/engine';
import { TriggerEnter, RigidBody2D, pairWith } from '@vibe-engine/engine/2d';
import { Player } from '../components/player.component.ts';
import { Coin } from '../components/coin.component.ts';
import { Hazard } from '../components/hazard.component.ts';
import { Goal } from '../components/goal.component.ts';
import { GameState } from '../components/game-state.component.ts';
import { CoinCollected, PlayerHurt } from '../events/gameplay.events.ts';

const INVULNERABLE_FRAMES = 90;
const KNOCKBACK = { x: 160, y: -220 };

export const PickupsAndDamage = defineSystem('gameplay.contacts', {
  stage: 'postPhysics',
  reads: [TriggerEnter],

  update({ world, events, emit }) {
    const game = world.entity('game').write(GameState);
    if (game.status !== 'playing') return;

    for (const hit of events.read(TriggerEnter)) {
      // Payload é JSON puro ({ a, b, normal }). `pairWith` devolve [lado com Player, outro lado] ou null.
      const pair = pairWith(world, hit, Player);
      if (!pair) continue;
      const [player, other] = pair;

      if (other.has(Coin)) {
        const { value } = other.read(Coin);
        game.score += value;
        world.despawn(other.id); // aplicado no fim do stage, depois dos listeners
        emit(CoinCollected, { coin: other.id, value, score: game.score });
      }

      if (other.has(Hazard)) {
        const p = player.write(Player);
        if (p.invulnerableFrames > 0) continue;
        game.lives -= other.read(Hazard).damage;
        p.invulnerableFrames = INVULNERABLE_FRAMES;
        const side = hit.normal.x >= 0 ? 1 : -1;
        player.write(RigidBody2D).velocity = { x: KNOCKBACK.x * side, y: KNOCKBACK.y };
        emit(PlayerHurt, { by: other.id, livesLeft: game.lives });
      }

      if (other.has(Goal)) game.status = 'won';
    }

    if (game.lives <= 0) game.status = 'lost';
  },
});
