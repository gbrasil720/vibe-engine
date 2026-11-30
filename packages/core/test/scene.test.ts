import { test } from 'node:test';
import assert from 'node:assert/strict';
import { World, defineComponent, defineEvent, defineListener, definePrefab, defineScene, defineState, defineSystem, t } from '@vibe-engine/core';

const Position = defineComponent('Position', { x: t.number(), y: t.number() });
const Patrol = defineComponent('Patrol', { fromX: t.number(), toX: t.number() });
const Hazard = defineComponent('Hazard', { damage: t.int({ default: 1 }) });
const GameState = defineComponent('GameState', { lives: t.int({ default: 3 }), status: t.enum(['playing', 'won', 'lost'], { default: 'playing' }) });
const Turret = defineComponent('Turret', {});

const slime = definePrefab('slime', (p: { fromX: number; toX: number; y: number }) => [
  Position({ x: p.fromX, y: p.y }),
  Patrol({ fromX: p.fromX, toX: p.toX }),
  Hazard({ damage: 1 }),
]);

const turret = definePrefab('turret', (p: { x: number }) => ({
  components: [Position({ x: p.x, y: 0 }), Turret()],
  children: { barrel: [Position({ x: p.x + 8, y: 0 })] },
}));

test('prefabs return composable component lists, with children and their origin', () => {
  const out = slime({ fromX: 260, toX: 360, y: 232 });
  assert.equal(out.length, 3);
  assert.deepEqual(out.prefab, { id: 'slime', params: { fromX: 260, toX: 360, y: 232 } });
  const boss = [...slime({ fromX: 0, toX: 10, y: 0 }).filter((c) => c.component !== Hazard), Hazard({ damage: 3 })];
  const w = new World();
  w.spawn('boss', boss);
  assert.equal(w.entity('boss').read(Hazard).damage, 3);
  w.spawn('turret-1', turret({ x: 100 }));
  assert.equal(w.entity('turret-1').child('barrel').read(Position).x, 108);
  assert.throws(() => definePrefab('Slime', () => []), /kebab-case/);
});

const Won = defineEvent<{ lives: number }>('level.won');

const Rules = defineSystem('gameplay.rules', {
  stage: 'update',
  query: [GameState],
  update({ entities, emit, scene, time }) {
    const game = entities[0]!.write(GameState);
    if (time.tick === 2 && game.status === 'playing') {
      game.status = 'won';
      emit(Won, { lives: game.lives });
      scene.go(scene.next ?? scene.id!, { delay: { ticks: 3 } });
    }
  },
});

const heard: string[] = [];
const Announcer = defineListener('ui.announcer', (on) => on(Won, ({ lives }, { scene }) => heard.push(`${scene.id}:${lives}`)));

function game() {
  heard.length = 0;
  return new World({
    seed: 5,
    scenes: {
      'level-1': defineScene({
        systems: [Rules],
        listeners: [Announcer],
        next: 'level-2',
        setup({ spawn, params }) {
          spawn('game', [GameState({ lives: (params as { lives?: number } | undefined)?.lives ?? 3 })]);
          spawn('slime-1', slime({ fromX: 260, toX: 360, y: 232 }));
        },
      }),
      'level-2': defineScene({
        async setup({ spawn }) {
          await Promise.resolve(); // ex.: ler uma listagem
          spawn('boss', [Position({ x: 0, y: 0 }), Hazard({ damage: 5 })]);
        },
      }),
    },
  });
}

test('start runs setup before the first tick; scene info is in ctx and in the snapshot', async () => {
  const w = game();
  await w.start('level-1', { lives: 2 });
  assert.equal(w.observe().scene, 'level-1');
  assert.equal(w.entity('game').read(GameState).lives, 2);
  assert.deepEqual(w.getSchedule().update, ['gameplay.rules']);
});

test('scene.go with delay switches at the end of the tick; async setup must be awaited', async () => {
  const w = game();
  await w.start('level-1');
  w.step(3); // tick 2: won, change scheduled for tick 5
  assert.deepEqual(heard, ['level-1:3']);
  assert.equal(w.observe().scene, 'level-1');
  w.step(3); // the change runs at the end of tick 5 and level-2 starts loading
  assert.throws(() => w.step(1), /scene 'level-2' is still loading; await world\.ready\(\)/);
  await w.ready();
  assert.equal(w.observe().scene, 'level-2');
  assert.equal(w.exists('slime-1'), false); // a scene change destroys the previous scene's entities
  assert.equal(w.entity('boss').read(Hazard).damage, 5);
  assert.deepEqual(w.getSchedule().update, []); // and its systems
  w.step(1);
});

test('restart reloads the same scene with the same params; the same run gives the same hash', async () => {
  const run = async () => {
    const w = game();
    await w.start('level-1', { lives: 1 });
    w.step(1);
    w.entity('game').write(GameState).lives = 0;
    w.sceneControl.restart();
    w.step(1);
    return w;
  };
  const a = await run();
  assert.equal(a.entity('game').read(GameState).lives, 1);
  assert.equal(a.hash(), (await run()).hash());
});

test('scene errors name the scene and source file; duplicate ids point at the spawn call', async () => {
  const dup = new World({ scenes: { broken: defineScene({ setup({ spawn }) { spawn('coin-1', []); spawn('coin-1', []); } }) } });
  await assert.rejects(dup.start('broken'), /entity 'coin-1' already exists \(at test\/scene\.test\.ts:\d+\)/);

  const failing = new World({ scenes: { bad: defineScene({ async setup() { throw new Error('missing listing'); } }) } });
  await assert.rejects(failing.start('bad'), /scene 'bad' \(test\/scene\.test\.ts:\d+\): setup failed: missing listing/);
  assert.throws(() => failing.step(1), /setup failed: missing listing/);

  const w = game();
  await w.start('level-1');
  assert.throws(() => w.sceneControl.go('level-9'), /scene 'level-9' does not exist \(known: level-1, level-2\)/);
  w.sceneControl.go('level-2');
  assert.throws(() => w.sceneControl.go('level-1'), /already pending/);
  assert.throws(() => new World({ scenes: { Level1: defineScene({}) } }), /kebab-case/);
});

test('states: entering runs onEnter, scoped entities leave on exit, systems with `when` only run while active', async () => {
  const log: string[] = [];
  const Paused = defineState('paused', {
    onEnter: ({ world }) => {
      world.spawn('pause-overlay', [Position({ x: 0, y: 0 })], { scope: Paused });
      log.push('enter');
    },
    onExit: () => log.push('exit'),
  });
  const Menu = defineSystem('ui.pause-menu', { stage: 'update', when: [Paused], update: () => { log.push('menu'); } });
  const Toggle = defineSystem('ui.toggle', { stage: 'update', update: ({ state, time }) => {
    if (time.tick === 0) state.enter(Paused);
    if (time.tick === 2) state.exit(Paused);
  } });
  const w = new World();
  w.addSystems([Toggle, Menu]);
  w.step(1);
  assert.deepEqual(w.observe().states, ['paused']);
  assert.equal(w.exists('pause-overlay'), true);
  w.step(2);
  assert.deepEqual(log, ['enter', 'menu', 'menu', 'exit']);
  assert.equal(w.exists('pause-overlay'), false);
  assert.deepEqual(w.observe().states, []);
  assert.throws(() => defineState('Paused'), /kebab-case/);
});
