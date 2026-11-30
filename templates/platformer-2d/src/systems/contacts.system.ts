import { defineSystem } from '@vibe-engine/core';
import { RigidBody2D, Tilemap, Transform2D, TriggerEnter, pairWith } from '@vibe-engine/2d';
import { Player } from '../components/player.component.ts';
import { Enemy } from '../components/enemy.component.ts';
import { Coin, Goal, Hazard } from '../components/pickup.component.ts';
import { Level } from '../components/level.component.ts';
import { Bullet } from '../components/gun.component.ts';
import { BulletImpact, CoinCollected, EnemyDefeated, EnemyHit, LevelCompleted, PlayerHurt } from '../events/gameplay.events.ts';

/** O que acontece quando algo encosta: player × moeda/inimigo/espinho/bandeira, bala × inimigo/parede. */
export const Contacts = defineSystem('gameplay.contacts', {
  stage: 'postPhysics',
  reads: [TriggerEnter],
  update({ world, events, emit, scene }) {
    for (const hit of events.read(TriggerEnter)) {
      const shot = pairWith(world, hit, Bullet);
      if (shot) {
        const [bullet, target] = shot;
        if (!world.exists(bullet.id) || !world.exists(target.id)) continue;
        if (target.has(Enemy)) {
          const en = target.write(Enemy);
          en.hp = Math.max(0, en.hp - bullet.read(Bullet).damage);
          en.flash = 12;
          en.knock = Math.sign(bullet.read(RigidBody2D).velocity.x) * 150;
          world.despawn(bullet.id);
          if (en.hp === 0) {
            world.despawn(target.id);
            emit(EnemyDefeated, { enemy: target.id, how: 'shot' });
          } else {
            emit(EnemyHit, { enemy: target.id, hpLeft: en.hp });
          }
        } else if (target.has(Tilemap)) {
          const at = bullet.read(Transform2D);
          emit(BulletImpact, { x: at.x, y: at.y });
          world.despawn(bullet.id); // bateu no chão ou numa plataforma
        }
        continue;
      }
      const pair = pairWith(world, hit, Player);
      if (!pair) continue;
      const [player, other] = pair;
      if (!world.exists(other.id)) continue; // já tratado neste tick

      if (other.has(Coin)) {
        const p = player.write(Player);
        p.coins++;
        world.despawn(other.id);
        emit(CoinCollected, { coin: other.id, total: p.coins });
      } else if (other.has(Enemy)) {
        // Caindo e acima do inimigo: pisou. Senão, o inimigo machuca.
        const body = player.write(RigidBody2D);
        if (body.velocity.y > 0 && player.read(Transform2D).y < other.read(Transform2D).y) {
          body.velocity.y = -player.read(Player).jump * 0.6;
          world.despawn(other.id);
          emit(EnemyDefeated, { enemy: other.id, how: 'stomp' });
        } else {
          emit(PlayerHurt, { by: other.id, livesLeft: player.read(Player).lives - 1 });
        }
      } else if (other.has(Hazard)) {
        emit(PlayerHurt, { by: other.id, livesLeft: player.read(Player).lives - 1 });
      } else if (other.has(Goal)) {
        const level = world.entity('level').write(Level);
        if (level.status !== 'playing') continue;
        const p = player.write(Player);
        p.frozen = true;
        level.status = scene.next ? 'completed' : 'won';
        emit(LevelCompleted, { level: level.number, coins: p.coins });
        // Vidas e moedas seguem para a próxima fase pelos params da cena (resources chegam com a #55).
        if (scene.next) scene.go(scene.next, { params: { lives: p.lives, coins: p.coins }, delay: { seconds: 1.5 } });
        else scene.go('main-menu', { delay: { seconds: 3 } });
      }
    }
  },
});
