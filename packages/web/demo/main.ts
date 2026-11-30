/** Demo 2D mínima: prova core + física + renderer + runtime de browser juntos. */
import { World, defineComponent, defineInput, defineScene, defineSystem, definePrefab, t } from '@vibe-engine/core';
import { Camera2D, Collider2D, Grounded, RigidBody2D, Sprite, Transform2D, TriggerEnter, createPhysics2D, pairWith } from '@vibe-engine/2d';
import { createRenderer2D } from '@vibe-engine/renderer-2d';
import { startGame } from '@vibe-engine/web';

const Player = defineComponent('Player', { speed: t.number({ default: 180 }), jump: t.number({ default: 460 }), coins: t.int() });
const Coin = defineComponent('Coin', {});

const controls = defineInput({
  move: { type: 'axis', keyboard: { negative: ['ArrowLeft', 'KeyA'], positive: ['ArrowRight', 'KeyD'] } },
  jump: { type: 'button', keyboard: ['Space', 'ArrowUp', 'KeyW'] },
});

const solid = definePrefab('solid', (p: { x: number; y: number; w: number; h: number }) => [
  Transform2D({ x: p.x, y: p.y }), Collider2D.box({ width: p.w, height: p.h }), Sprite({ width: p.w, height: p.h, color: '#1a1a1a' }),
]);
const coin = definePrefab('coin', (p: { x: number; y: number }) => [
  Transform2D({ x: p.x, y: p.y }), Collider2D.circle({ radius: 8, trigger: true }), Sprite({ width: 14, height: 14, color: '#9a9a9a' }), Coin(),
]);

const Controller = defineSystem('player.controller', {
  query: [Player, RigidBody2D],
  optional: [Grounded],
  update({ entities, input }) {
    for (const e of entities) {
      const p = e.read(Player);
      const body = e.write(RigidBody2D);
      body.velocity.x = input.axis('move') * p.speed;
      if (input.pressed('jump') && e.has(Grounded)) body.velocity.y = -p.jump;
      if (input.axis('move') !== 0) e.write(Sprite).flipX = input.axis('move') < 0;
    }
  },
});

const Pickups = defineSystem('gameplay.pickups', {
  stage: 'postPhysics',
  reads: [TriggerEnter],
  update({ world, events }) {
    for (const hit of events.read(TriggerEnter)) {
      const pair = pairWith(world, hit, Player);
      if (!pair?.[1].has(Coin)) continue;
      pair[0].write(Player).coins++;
      world.despawn(pair[1].id);
    }
  },
});

const level = defineScene({
  systems: [Controller, Pickups],
  setup({ spawn }) {
    spawn('ground', solid({ x: 960, y: 300, w: 1920, h: 32 }));
    spawn('platform-1', solid({ x: 420, y: 200, w: 160, h: 16 }));
    spawn('platform-2', solid({ x: 760, y: 140, w: 160, h: 16 }));
    [[300, 260], [420, 170], [760, 110], [1100, 260], [1400, 260]].forEach(([x, y], i) => spawn(`coin-${i + 1}`, coin({ x: x!, y: y! })));
    spawn('player', [Transform2D({ x: 64, y: 240 }), RigidBody2D({ ccd: true }), Collider2D.box({ width: 24, height: 32, friction: 0 }), Sprite({ width: 24, height: 32, color: '#5a5a5a', layer: 1 }), Player()]);
    spawn('camera', [Camera2D({ follow: 'player', bounds: { x: 0, y: 0, width: 1920, height: 320 } })]);
  },
});

const world = new World({ input: controls, scenes: { 'level-1': level } });
world.setPhysics(await createPhysics2D());
await world.start('level-1');
const renderer = await createRenderer2D({ parent: document.getElementById('game')!, width: 960, height: 320 });
const hud = document.getElementById('hud')!;
startGame(world, {
  expose: true,
  renderer: {
    render(w) {
      renderer.render(w);
      hud.textContent = `tick ${w.frame} · moedas ${w.entity('player').read(Player).coins}/5 · hash ${w.hash()}   (← → andar · espaço pular)`;
    },
  },
});
