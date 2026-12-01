import { UiText, defineSystem } from '@vibe-engine/core';
import { RigidBody3D, Transform3D, TriggerEnter, pairWith } from '@vibe-engine/3d';
import { Player } from '../components/player.component.ts';
import { Coin, Game } from '../components/game.component.ts';

/** Moeda pega (com som posicional), queda da arena (perde vida, volta ao início), vitória e game over. */
export const Rules = defineSystem('game.rules', {
  stage: 'postPhysics',
  reads: [TriggerEnter],
  update({ world, events, scene, audio }) {
    const game = world.entity('game').write(Game);
    const player = world.entity('player');
    for (const hit of events.read(TriggerEnter)) {
      const pair = pairWith(world, hit, Player);
      if (!pair?.[1].has(Coin) || !world.exists(pair[1].id)) continue;
      player.write(Player).coins++;
      audio.play('audio/coin', { at: pair[1].id, volume: 0.6 }); // posicional: sai de onde a moeda estava
      world.despawn(pair[1].id);
    }
    if (game.status !== 'playing') return;
    game.ticks++;
    const p = player.read(Player);
    if (player.read(Transform3D).position.y < -6) {
      const pw = player.write(Player);
      pw.lives--;
      const t = player.write(Transform3D);
      t.position = { ...p.spawn };
      player.write(RigidBody3D).velocity = { x: 0, y: 0, z: 0 };
      if (pw.lives === 0) { game.status = 'game-over'; scene.restart({ delay: { seconds: 2.5 } }); }
    }
    if (p.coins >= game.coinsTotal) { game.status = 'won'; scene.restart({ delay: { seconds: 4 } }); }
  },
});

/** Moedas giram (visual simples, mas na simulação: dá para ver no estado). */
export const CoinSpin = defineSystem('coin.spin', {
  stage: 'update',
  query: [Coin, Transform3D],
  update({ entities, time }) {
    const a = time.elapsed * 3;
    for (const e of entities) e.write(Transform3D).rotation = { x: 0, y: Math.sin(a / 2), z: 0, w: Math.cos(a / 2) };
  },
});

/** HUD derivado do estado (ver regra "mostrar valor = derivar do estado"). */
export const Hud = defineSystem('ui.hud', {
  stage: 'update',
  update({ world }) {
    if (!world.exists('hud/coins')) return;
    const game = world.entity('game').read(Game);
    const p = world.entity('player').read(Player);
    const set = (id: string, text: string) => { if (world.entity(id).read(UiText).text !== text) world.entity(id).write(UiText).text = text; };
    set('hud/coins', `moedas ${p.coins}/${game.coinsTotal}`);
    set('hud/lives', `vidas ${p.lives}`);
    set('hud/time', `${(game.ticks / 60).toFixed(1)} s`);
    set('banner', game.status === 'won' ? `pegou tudo em ${(game.ticks / 60).toFixed(1)} s!` : game.status === 'game-over' ? 'game over' : '');
  },
});
