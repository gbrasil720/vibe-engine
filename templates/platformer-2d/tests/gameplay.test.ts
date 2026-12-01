/**
 * Testes headless do template (#20): só estado e eventos, sem tela.
 * `pnpm test` roda; o mesmo jogo abre no browser com `pnpm dev`.
 * Para isolar uma regra, o teste põe o player perto do que quer testar
 * (escrever Transform2D teletransporta o corpo).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { openScene } from '@vibe-engine/cli';
import { memorySaveStore } from '@vibe-engine/core';
import { Progress } from '../src/saves/progress.save.ts';
import { UiImage, UiText, type World } from '@vibe-engine/core';
import { Grounded, RigidBody2D, Sprite, SpriteShader, Transform2D } from '@vibe-engine/2d';
import { PostEffect } from '@vibe-engine/core';
import { Player } from '../src/components/player.component.ts';
import { Level } from '../src/components/level.component.ts';
import { Enemy } from '../src/components/enemy.component.ts';
import { Gun } from '../src/components/gun.component.ts';

const root = fileURLToPath(new URL('..', import.meta.url));
const GROUND_Y = 168; // centro do player em pé no chão da linha 10 (topo em y=180; caixa vai até y+12)
const PIT_X = 20 * 18 + 9; // primeiro buraco da fase 1
const open = (scene = 'level-1', seed = 1) => openScene(root, { scene, seed });
const player = (w: World) => w.entity('player');
const pos = (w: World, id: string) => w.entity(id).read(Transform2D);
const events = (w: World, name: string) => w.observe({ entityIds: [] }).events.filter((e) => e.name === name);
function teleport(w: World, x: number, y: number) {
  const t = player(w).write(Transform2D);
  t.x = x;
  t.y = y;
  player(w).write(RigidBody2D).velocity = { x: 0, y: 0 };
}

test('the player lands on the ground and is Grounded; observe shows Transform2D and Grounded', async () => {
  const w = await open();
  w.step(30);
  const p = w.observe({ entityIds: ['player'] }).entities.player!;
  assert.ok('Grounded' in p && 'Transform2D' in p);
  const y = (p.Transform2D as { y: number }).y;
  assert.ok(Math.abs(y - GROUND_Y) < 1, `stands on the ground, got y=${y}`);
});

test('move walks; jump only from the ground, no double jump', async () => {
  const w = await open();
  w.step(30);
  const x0 = pos(w, 'player').x;
  w.input.set('move', 1);
  w.step(20);
  assert.ok(pos(w, 'player').x > x0 + 30, 'walked right');
  w.input.set('move', 0);
  w.input.set('jump', true); // segurando: pulo inteiro
  w.step(2);
  assert.ok(player(w).read(RigidBody2D).velocity.y < -250, 'jumped');
  assert.equal(events(w, 'player.jumped').length, 1);
  w.step(12);
  w.input.set('jump', false);
  w.step(1);
  w.input.set('jump', true); // de novo no ar, depois da janela de coyote
  w.step(2);
  assert.equal(events(w, 'player.jumped').length, 1, 'no double jump');
  w.input.set('jump', false);
  w.step(60);
  assert.ok(player(w).has(Grounded), 'lands again');
});

test('game feel: acceleration instead of instant speed', async () => {
  const w = await open();
  w.step(30);
  w.input.set('move', 1);
  w.step(2);
  const early = player(w).read(RigidBody2D).velocity.x;
  w.step(10);
  assert.ok(early > 0 && early < 120, `still accelerating after 2 ticks, got ${early}`);
  assert.equal(player(w).read(RigidBody2D).velocity.x, 120, 'top speed after a few ticks');
});

test('game feel: variable jump height (tap = short hop, hold = full jump)', async () => {
  const peak = async (holdTicks: number) => {
    const w = await open();
    w.step(30);
    const y0 = pos(w, 'player').y;
    w.input.set('jump', true);
    let top = y0;
    for (let i = 0; i < 70; i++) {
      if (i === holdTicks) w.input.set('jump', false);
      w.step(1);
      top = Math.min(top, pos(w, 'player').y);
    }
    return y0 - top;
  };
  const tap = await peak(1);
  const hold = await peak(30);
  assert.ok(hold > tap * 2, `full jump ${hold.toFixed(1)} px vs hop ${tap.toFixed(1)} px`);
  assert.ok(hold > 54, `a full jump clears a 3-tile platform, got ${hold.toFixed(1)} px`);
});

test('game feel: coyote time (jump right after walking off an edge)', async () => {
  const leaveEdge = async (lateTicks: number) => {
    const w = await open();
    w.step(30);
    teleport(w, PIT_X - 2 * 18, GROUND_Y); // dois tiles antes do buraco
    w.input.set('move', 1);
    let t = 0;
    while (player(w).has(Grounded) && t++ < 60) w.step(1);
    w.step(lateTicks);
    w.input.set('jump', true);
    w.step(2);
    return events(w, 'player.jumped').length;
  };
  assert.equal(await leaveEdge(3), 1, 'jumps 3 ticks after leaving the ground');
  assert.equal(await leaveEdge(12), 0, 'too late: falls');
});

test('game feel: jump buffer (press a little before landing)', async () => {
  const w = await open();
  w.step(30);
  teleport(w, pos(w, 'player').x, GROUND_Y - 40);
  let t = 0;
  while (pos(w, 'player').y < GROUND_Y - 8 && t++ < 60) w.step(1); // quase no chão
  assert.equal(player(w).has(Grounded), false);
  w.input.press('jump');
  w.step(8);
  assert.equal(events(w, 'player.jumped').length, 1, 'the early press still jumps on landing');
});

test('coins: touching one collects it and emits coin.collected', async () => {
  const w = await open();
  w.step(30);
  const coin = pos(w, 'coin-1');
  teleport(w, coin.x - 20, coin.y);
  w.input.set('move', 1);
  w.step(12); // a próxima moeda está 36 px adiante
  assert.equal(player(w).read(Player).coins, 1);
  assert.equal(w.exists('coin-1'), false);
  assert.deepEqual(events(w, 'coin.collected').map((e) => e.payload), [{ coin: 'coin-1', total: 1 }]);
});

test('enemies patrol inside their stretch of ground', async () => {
  const w = await open();
  const { left, right } = w.entity('enemy-1').read(Enemy);
  const xs: number[] = [];
  for (let i = 0; i < 600; i++) { w.step(1); xs.push(pos(w, 'enemy-1').x); }
  assert.ok(Math.min(...xs) >= left - 2 && Math.max(...xs) <= right + 2, 'stays in range');
  assert.ok(Math.max(...xs) - Math.min(...xs) > (right - left) * 0.9, 'walks the whole range');
});

test('landing on an enemy defeats it and bounces; walking into it hurts', async () => {
  const w = await open();
  w.step(30);
  const e = pos(w, 'enemy-1');
  teleport(w, e.x, e.y - 40);
  w.step(30);
  assert.equal(w.exists('enemy-1'), false, 'stomped');
  assert.equal(events(w, 'enemy.defeated').length, 1);
  assert.equal(player(w).read(Player).lives, 3, 'no damage when stomping');

  const w2 = await open();
  w2.step(30);
  const e2 = pos(w2, 'enemy-1');
  teleport(w2, e2.x - 30, GROUND_Y);
  w2.input.set('move', 1);
  w2.step(30);
  assert.equal(player(w2).read(Player).lives, 2, 'hurt from the side');
  assert.ok(player(w2).read(Player).invulnerable > 0, 'invulnerable for a while');
});

test('gun: aims where the input points, the player faces it, holding fire shoots at a fixed rate', async () => {
  const w = await open();
  w.step(30);
  w.input.set('aim', [-1, 0]);
  w.input.set('fire', true);
  w.step(30); // rate 14: tiros nos ticks 1, 15 e 29
  const shots = events(w, 'gun.fired');
  assert.equal(shots.length, 3);
  assert.deepEqual((shots[0]!.payload as { dir: unknown }).dir, { x: -1, y: 0 });
  assert.equal(player(w).read(Sprite).flipX, true, 'faces left');
  assert.equal(w.entity('gun').read(Transform2D).scaleY, -1, 'gun not upside down');
  const bullet = (shots[2]!.payload as { bullet: string }).bullet;
  assert.ok(pos(w, bullet).x < pos(w, 'player').x, 'bullet flies left');
});

test('gun: two shots defeat an enemy; bullets vanish on walls and after their lifetime', async () => {
  const w = await open();
  w.step(30);
  const e = pos(w, 'enemy-1');
  teleport(w, e.x - 70, GROUND_Y);
  w.input.set('aim', [1, 0.05]);
  w.input.set('fire', true);
  let t = 0;
  while (w.exists('enemy-1') && t++ < 120) w.step(1);
  assert.equal(w.exists('enemy-1'), false, 'defeated');
  assert.deepEqual(events(w, 'enemy.defeated').map((x) => x.payload), [{ enemy: 'enemy-1', how: 'shot' }]);
  assert.ok(w.entity('gun').read(Gun).shots >= 2);

  w.input.set('aim', [0, 1]); // no chão
  w.step(20);
  w.input.set('fire', false);
  w.step(70);
  assert.equal(Object.keys(w.observe().entities).filter((id) => id.startsWith('bullet-')).length, 0, 'no bullets left');
});

test('spikes hurt; falling off the map costs a life and respawns at the start', async () => {
  const w = await open();
  w.step(30);
  const id = Object.keys(w.observe().entities).find((k) => k.startsWith('spikes-'))!;
  teleport(w, pos(w, id).x, 150);
  w.step(30);
  assert.equal(player(w).read(Player).lives, 2);
  assert.equal((events(w, 'player.hurt')[0]!.payload as { by: string }).by, id);

  const w2 = await open();
  w2.step(30);
  teleport(w2, PIT_X, 150);
  w2.step(90);
  const p = player(w2).read(Player);
  assert.equal(p.lives, 2);
  assert.ok(Math.abs(pos(w2, 'player').x - p.spawn.x) < 1, 'back at the spawn point');
});

test('losing every life is game over and restarts level 1 with 3 lives', async () => {
  const w = await open();
  w.step(30);
  player(w).write(Player).lives = 1;
  teleport(w, PIT_X, 150);
  w.step(60);
  assert.equal(w.entity('level').read(Level).status, 'game-over');
  assert.equal(player(w).read(Player).frozen, true);
  w.step(150);
  assert.equal(w.observe().scene, 'level-1');
  assert.equal(player(w).read(Player).lives, 3);
});

test('the flag completes level 1 and carries lives and coins into level 2; level 2 flag wins', async () => {
  const w = await open();
  w.step(30);
  player(w).write(Player).coins = 4;
  const flag = pos(w, 'goal');
  teleport(w, flag.x - 20, GROUND_Y);
  w.input.set('move', 1);
  w.step(20);
  assert.equal(w.entity('level').read(Level).status, 'completed');
  assert.deepEqual(events(w, 'level.completed').map((e) => e.payload), [{ level: 1, coins: 4 }]);
  w.step(100);
  assert.equal(w.observe().scene, 'level-2');
  assert.equal(player(w).read(Player).coins, 4);
  assert.equal(w.entity('level').read(Level).number, 2);

  const w2 = await open('level-2');
  w2.step(30);
  const flag2 = pos(w2, 'goal');
  teleport(w2, flag2.x - 20, flag2.y);
  w2.input.set('move', 1);
  w2.step(30);
  assert.equal(w2.entity('level').read(Level).status, 'won');
});

test('audio: scene music starts; game events play their sounds (checked headless, no speakers)', async () => {
  const w = await open();
  w.step(30);
  w.input.set('jump', true);
  w.step(2);
  w.input.set('jump', false);
  w.input.set('aim', [1, 0]);
  w.input.press('fire');
  w.step(2);
  const sounds = w.observe({ entityIds: [] }).events.filter((e) => e.name.startsWith('audio.')).map((e) => (e.payload as { sound?: string; track?: string }).sound ?? `music:${(e.payload as { track: string }).track}`);
  assert.deepEqual(sounds, ['music:audio/music-theme', 'audio/jump', 'audio/shoot']);
});

test('juice: jump stretches, landing squashes, both settle back to scale 1', async () => {
  const w = await open();
  w.step(30);
  w.input.set('jump', true);
  w.step(2);
  assert.ok(pos(w, 'player').scaleY > 1.1, 'stretched on jump');
  w.input.set('jump', false);
  let landed = false;
  for (let i = 0; i < 90 && !landed; i++) { w.step(1); landed = events(w, 'player.landed').length > 0; }
  assert.ok(landed, 'landed');
  assert.ok(pos(w, 'player').scaleY < 0.95, 'squashed on landing');
  w.step(30);
  assert.deepEqual([pos(w, 'player').scaleX, pos(w, 'player').scaleY], [1, 1]);
});

test('juice: stomping shakes the camera and freezes the action for a few ticks (hit-stop)', async () => {
  const w = await open();
  w.step(30);
  const e = pos(w, 'enemy-1');
  teleport(w, e.x, e.y - 40);
  let t = 0;
  while (w.exists('enemy-1') && t++ < 40) w.step(1);
  assert.ok(w.hitStopLeft > 0, 'hit-stop active right after the stomp');
  assert.ok(events(w, 'camera.shake').some((x) => (x.payload as { amount: number }).amount >= 2), 'shake');
  const enemyX = Object.keys(w.observe().entities).includes('enemy-2') ? pos(w, 'enemy-2').x : null;
  w.step(1);
  if (enemyX !== null) assert.equal(pos(w, 'enemy-2').x, enemyX, 'the world is frozen during hit-stop');
});

test('feel: recoil kicks the gun back and pushes the player against the shot', async () => {
  const w = await open();
  w.step(30);
  w.input.set('aim', [1, 0]);
  w.step(1);
  const restX = pos(w, 'gun').x - pos(w, 'player').x;
  w.input.press('fire');
  w.step(1);
  assert.ok(player(w).read(RigidBody2D).velocity.x < -30, 'pushed left when shooting right');
  assert.ok(w.entity('gun').read(Gun).kick > 1, 'gun kicked back');
  w.step(1); // a arma é posicionada antes do tiro: o coice aparece no tick seguinte
  assert.ok(pos(w, 'gun').x - pos(w, 'player').x < restX, 'gun drawn closer to the body');
  w.step(20);
  assert.equal(w.entity('gun').read(Gun).kick, 0, 'kick settles');
});

test('feel: getting hurt knocks the player away from the source and takes control for a moment', async () => {
  const w = await open();
  w.step(30);
  const e = pos(w, 'enemy-1');
  teleport(w, e.x - 30, GROUND_Y);
  w.input.set('move', 1); // andando para o inimigo
  let t = 0;
  while (player(w).read(Player).lives === 3 && t++ < 60) w.step(1);
  w.step(1);
  assert.ok(player(w).read(RigidBody2D).velocity.x < -100, 'thrown back, away from the enemy, even holding right');
  assert.ok(player(w).read(Player).stun > 0, 'no control while stunned');
});

test('shaders: getting hurt flashes the player white (flash uniform from state), fading in a few ticks', async () => {
  const w = await open();
  w.step(30);
  const flash = () => player(w).read(SpriteShader).uniforms.amount as number;
  assert.equal(flash(), 0);
  const e = pos(w, 'enemy-1');
  teleport(w, e.x - 30, GROUND_Y);
  w.input.set('move', 1);
  let t = 0;
  while (player(w).read(Player).lives === 3 && t++ < 60) w.step(1);
  assert.equal(flash(), 1, 'full flash on the hit tick');
  assert.deepEqual(w.observe({ entityIds: ['player'] }).entities.player!.SpriteShader, { shader: 'flash', uniforms: { amount: 1 } });
  w.step(5 + 3); // o hit-stop do dano segura 5 ticks; depois apaga
  assert.ok(flash() > 0 && flash() < 1, 'fading');
  w.step(10);
  assert.equal(flash(), 0, 'gone after the flash ticks');
});

test('shaders: defeating an enemy spawns a shockwave post effect at it, which expands and goes away', async () => {
  const w = await open();
  w.step(30);
  const e = pos(w, 'enemy-1');
  teleport(w, e.x, e.y - 40);
  let t = 0;
  while (w.exists('enemy-1') && t++ < 40) w.step(1);
  w.step(1);
  const wave = w.entity('shockwave-enemy-1').read(PostEffect);
  assert.equal(wave.shader, 'shockwave');
  const center = wave.uniforms.center as { x: number; y: number };
  assert.ok(Math.abs(center.x - e.x) < 40, 'centered near the enemy');
  const p0 = wave.uniforms.progress as number;
  w.step(5);
  assert.ok((w.entity('shockwave-enemy-1').read(PostEffect).uniforms.progress as number) > p0, 'expands');
  w.step(40);
  assert.equal(w.exists('shockwave-enemy-1'), false, 'removed at the end');
});

test('feel: a shot pushes the enemy in the bullet direction, within its patrol range', async () => {
  const w = await open();
  w.step(30);
  const e = pos(w, 'enemy-1');
  teleport(w, e.x - 70, GROUND_Y);
  w.input.set('aim', [1, 0.05]);
  w.input.press('fire');
  let t = 0;
  while (events(w, 'enemy.hit').length === 0 && t++ < 60) w.step(1);
  assert.ok(w.entity('enemy-1').read(Enemy).knock > 50, 'knocked right');
  const { left, right } = w.entity('enemy-1').read(Enemy);
  w.step(30);
  const x = pos(w, 'enemy-1').x;
  assert.ok(x >= left - 3 && x <= right + 3, 'stays on its ground');
});

test('ui: the main menu starts the game by button id (keyboard focus lands on "jogar")', async () => {
  const w = await open('main-menu');
  w.step(1);
  assert.equal(w.ui.focused(), 'menu/play');
  w.ui.click('menu/controls');
  w.step(1);
  assert.equal(w.entity('controls').visible, true);
  w.ui.confirm(); // foco foi para "controles" com o clique; navegar de volta e confirmar
  w.ui.navigate('prev');
  w.ui.confirm();
  w.step(2);
  assert.equal(w.observe().scene, 'level-1');
  assert.equal(player(w).read(Player).lives, 3);
});

test('ui: the HUD shows lives, coins and level as state; the banner follows the level status', async () => {
  const w = await open();
  w.step(2);
  assert.equal(w.entity('hud/coins').read(UiText).text, 'moedas 0');
  assert.equal(w.entity('hud/level').read(UiText).text, 'fase 1');
  player(w).write(Player).coins = 5;
  player(w).write(Player).lives = 2;
  w.step(1);
  assert.equal(w.entity('hud/coins').read(UiText).text, 'moedas 5');
  assert.equal(w.entity('hud/heart-3').read(UiImage).asset, 'sprites/heart-empty');
  assert.equal(w.entity('banner').read(UiText).text, '');
});

test('ui: Esc pauses (world frozen, menu with focus), "continuar" resumes, "reiniciar" restarts', async () => {
  const w = await open();
  w.step(30);
  w.input.press('pause');
  w.step(1);
  assert.equal(w.paused, true);
  assert.equal(w.entity('pause-menu').visible, true);
  w.step(1); // o foco entra no passo de UI do começo do tick seguinte
  assert.equal(w.ui.focused(), 'pause-menu/resume');
  const x = pos(w, 'enemy-1').x;
  w.step(30);
  assert.equal(pos(w, 'enemy-1').x, x, 'nothing moves while paused');
  w.ui.click('pause-menu/resume');
  w.step(1);
  assert.equal(w.paused, false);
  assert.equal(w.entity('pause-menu').visible, false);
  player(w).write(Player).coins = 3;
  w.input.press('pause');
  w.step(1);
  w.ui.click('pause-menu/restart');
  w.step(2);
  assert.equal(player(w).read(Player).coins, 0, 'restarted');
  assert.equal(w.paused, false);
});

test('saves: finishing a level records progress; the main menu shows the record', async () => {
  const saves = memorySaveStore();
  const w = await openScene(root, { scene: 'level-1', saves });
  w.step(30);
  player(w).write(Player).coins = 6;
  const flag = pos(w, 'goal');
  teleport(w, flag.x - 20, GROUND_Y);
  w.input.set('move', 1);
  w.step(20);
  assert.deepEqual(w.saves.load(Progress), { bestCoins: 6, levelReached: 2, wins: 0 });
  assert.ok(saves.read('progress/default'), 'written to the store after the tick');

  const menu = await openScene(root, { scene: 'main-menu', saves });
  menu.step(1);
  assert.equal(menu.entity('records').read(UiText).text, 'recorde: 6 moedas · fase 2');
});

test('particles: jumping, shooting and stomping request bursts (visual, but checked headless by event)', async () => {
  const w = await open();
  w.step(30);
  w.input.set('jump', true);
  w.step(2);
  w.input.set('jump', false);
  w.input.set('aim', [1, 0]);
  w.input.press('fire');
  w.step(1);
  const presets = () => events(w, 'particles.burst').map((e) => (e.payload as { preset: string }).preset);
  assert.deepEqual(presets(), ['dust', 'sparks']);
  const e = pos(w, 'enemy-1');
  teleport(w, e.x, e.y - 40);
  let t = 0;
  while (w.exists('enemy-1') && t++ < 40) w.step(1);
  assert.ok(presets().includes('explosion'));
});

test('same seed and inputs give equal snapshots (replay of a recording)', async () => {
  const play = async (w: World) => {
    w.input.set('move', 1);
    w.step(40);
    w.input.press('jump');
    w.step(200);
    return w;
  };
  const live = await play(await open('level-1', 7));
  const replay = await open('level-1', 7);
  replay.input.schedule(live.input.recorded());
  replay.step(240);
  assert.equal(replay.hash(), live.hash());
  assert.deepEqual(replay.observe(), live.observe());
});

test('vibe run --headless --json works on the template', () => {
  const bin = fileURLToPath(import.meta.resolve('@vibe-engine/cli').replace(/index\.(ts|js)$/, 'bin.$1')); // src no checkout da engine, dist instalado do npm
  const out = JSON.parse(execFileSync(process.execPath, [bin, 'run', '--headless', '--scene', 'level-1', '--frames', '60', '--entities', 'player', '--json'], { cwd: root, encoding: 'utf8' }));
  assert.equal(out.scene, 'level-1');
  assert.ok('Grounded' in out.entities.player && 'Transform2D' in out.entities.player);
});
