# vibe-engine

**An open-source TypeScript game engine that is code-first, headless-first and AI-native.**

You write your game as plain TypeScript. Every game also runs without a screen, so it can be tested like any other software. An AI agent can create, run, play, inspect, test, fix and build that game through a CLI and an MCP server. No visual editor is required.

> **Status: pre-alpha.** Phase 0 (foundations) is done. The Core API is specified in [RFC-001](docs/03-architecture/engine-core.md), and Phase 1 implementation is starting. The code samples below show the **target API** from RFC-001 and the example projects. They don't run yet. Follow the [roadmap](#roadmap) to see what exists today.

---

## What it is

| | |
|---|---|
| **Code is the source of truth** | Scenes, prefabs, components, systems, UI and saves are all `.ts` files. Diffs are readable, reviews are normal, and Git works the way it always does. There is no binary scene format. |
| **Headless-first** | The simulation runs in Node with no DOM, canvas or GPU. Tests, CI, dedicated servers and agents all run the exact same game code. |
| **Deterministic by tick** | Fixed timestep, seeded randomness and per-tick input. The same seed, scene and inputs give the same state hash. We measured this across macOS arm64 (Node and Chrome) and Linux x86_64 ([ADR-0006](docs/04-engineering/adr/0006-render-physics-adapters.md)). |
| **AI-native** | A built-in MCP server lets agents run sessions, step ticks, send input, inspect entities and events, run tests and build. Each answer comes back as structured JSON, not as a guess from a screenshot. |
| **2D and 3D** | One shared core (ECS, scenes, events, input, tests, networking) with renderer and physics adapters: PixiJS for 2D, Babylon.js for 3D, Rapier (deterministic build) for physics. |
| **Multiplayer built in** | The server is authoritative. The same shared systems run on client and server, with prediction and reconciliation. Single-player runs the same code on a local server. |
| **Web first** | `vibe build` outputs a static client (HTML, JS, WASM and assets) plus an optional Node server. You can self-host it anywhere. Cloud services are optional and come later. |

### Why not Phaser or Godot?

Both are great engines. vibe-engine is built for a different workflow:

- **Phaser** is a 2D rendering framework. You add structure, testing, 3D and networking yourself.
- **Godot** is editor-first, so scenes and resources live in editor formats.

vibe-engine starts from four things:
- the game runs **headless and deterministic**;
- the game is **inspectable as data**;
- agents get a **first-class control protocol**;
- 2D, 3D and multiplayer share **one TypeScript codebase**.

---

## A taste of the developer experience

### Create a project

```bash
npm create vibe-engine@latest
```

```text
◆ vibe-engine · create

◇ Project name      coin-run
◇ Template          ● platformer-2d   ○ blank-2d   ○ blank-3d   ○ arena-3d   ○ voxel-multiplayer
◇ Set up agents?    ● Claude Code  ● Cursor  ○ Codex   (writes AGENTS.md, CLAUDE.md, .mcp.json)

✔ Project created in ./coin-run
✔ Template tests: 18 passed (1.4s)

  pnpm dev     → preview at http://localhost:5173
  pnpm test    → headless tests
```

Every template ships with passing tests. A new project starts green.

### One file per thing; the suffix says what it is

```text
src/
  components/player.component.ts     data, with a schema
  systems/patrol.system.ts           logic that runs every tick
  events/gameplay.events.ts          typed events
  listeners/sound-effects.listener.ts  "when X happens, do Y"
  prefabs/slime.prefab.ts            how to build an entity
  scenes/level-1.scene.ts            what exists in this level
  saves/progress.save.ts             versioned save format
  ui/hud.ui.ts                       screen-space UI
tests/level.test.ts
```

The engine discovers files by suffix, and agents can find everything with a single glob.

### Components are data, systems are behavior

```ts
// patrol.component.ts
export const Patrol = defineComponent('Patrol', {
  fromX: t.number(),
  toX: t.number(),
  speed: t.number({ default: 40, unit: 'px/s' }),
  direction: t.enum([-1, 1], { default: 1 }),
});

// patrol.system.ts
export const PatrolSystem = defineSystem('enemy.patrol', {
  stage: 'fixedUpdate',
  query: [Patrol, Transform2D, RigidBody2D],
  update({ entities }) {
    for (const e of entities) {
      const patrol = e.write(Patrol);
      const { x } = e.read(Transform2D);
      if (x <= patrol.fromX) patrol.direction = 1;
      if (x >= patrol.toX) patrol.direction = -1;
      e.write(RigidBody2D).velocity.x = patrol.direction * patrol.speed;
    }
  },
});
```

Any entity with a `Patrol` component patrols, whether it's a slime or a moving platform. Behavior comes from composition, not inheritance.

### Events and listeners keep rules and effects apart

```ts
export const CoinCollected = defineEvent<{ coin: string; value: number; score: number }>('coin.collected');

export const SoundEffects = defineListener('audio.sfx', (on) => {
  on(CoinCollected, () => playSound('audio/coin'));
  on(PlayerJumped, ({ fromGround }) => playSound('audio/jump', { pitch: fromGround ? 1 : 1.15 }));
});
```

Listeners run inside the tick, in a fixed order. A new effect is just a new file; the gameplay rule doesn't change.

### Scenes are TypeScript modules

```ts
// level-1.scene.ts  →  scene id "level-1"
export default defineScene({
  systems: [PlayerController, PatrolSystem, PickupsAndDamage, LevelRules],
  listeners: [SoundEffects, CoinBurst],
  next: 'level-2',
  setup({ spawn }) {
    spawn('player', player({ x: 32, y: 220 }));
    spawn('slime-1', slime({ fromX: 260, toX: 360, y: 232 }));
    spawn('game', [GameState({ lives: 3 })]);
  },
});
```

### Saves are versioned, with migrations

```ts
export const Progress = defineSave('progress', {
  version: 2,
  schema: {
    unlockedLevels: t.array(t.string(), { default: ['level-1'] }),
    totalCoins: t.int({ default: 0 }),
  },
  migrations: { 2: (v1) => ({ unlockedLevels: ['level-1'], totalCoins: v1.coins }) },
});
```

Where the save is stored depends on the environment: IndexedDB in the browser, a file on a server, memory in tests. The game code stays the same.

### TDD for games

```ts
gameTest('touching a coin adds score and removes the coin', async ({ game }) => {
  await game.start({ scene: 'level-1', seed: 1 });
  await game.input.hold('move', 1, { until: () => game.events(CoinCollected).length >= 1, maxFrames: 120 });

  expect(game.entity('coin-1').exists()).toBe(false);
  expect(game.entity('game').read(GameState).score).toBe(1);
});

gameTest('recorded speedrun still finishes the level', async ({ game }) => {
  const run = await game.replay('tests/fixtures/speedrun.inputs.json', { scene: 'level-1', seed: 1 });
  expect(run.events(LevelFinished)[0]?.payload).toEqual({ status: 'won', score: 8 });
});
```

```text
$ pnpm test
✖ double jump: second jump in the air (12 ms)
  expected PlayerJumped length 2, got 1
  at tick 41: input jump pressed, player not grounded, coyote expired
  replay: vibe replay r_8f2c
```

Tests check state and events first. Screenshots add to that, but don't replace it. Press F9 in the preview to record your inputs as a replay test.

### Agents work the same loop, through MCP

```text
you   › the slime walks through the wall at the end of its patrol

agent › game_run        { "scene": "level-1", "seed": 1, "headless": true }   → session s_31
agent › game_step       { "session": "s_31", "frames": 600 }
agent › entity_inspect  { "session": "s_31", "id": "slime-2", "components": ["Transform2D", "Patrol"] }
        → x: 694.2 (toX: 680), direction: 1   ← past the limit
agent   writes a failing test: "slime never leaves its patrol range"
agent   fixes patrol.system.ts
agent › run_test        → 7/7 passing (run r_a91e)
```

### Run it without a screen

```text
$ vibe run --headless --scene level-1 --frames 600 --inputs tests/fixtures/speedrun.inputs.json --json
{
  "runId": "r_77d1", "frames": 600, "simTimeMs": 10000,
  "events": { "coin.collected": 6, "player.jumped": 4, "player.hurt": 0 },
  "entities": { "player": { "Transform2D": { "x": 702.5, "y": 232 } } },
  "metrics": { "tickMs": { "p50": 0.11, "p95": 0.19 } }
}
```

### Multiplayer uses the same systems

```ts
export const Player = defineComponent('Player', {
  ownerId: t.string({ net: 'server' }),         // only the server writes it
  velocity: t.vec3({ net: 'predicted' }),       // owner predicts, server corrects
  yaw: t.number({ default: 0, net: 'predicted' }),
});

export const PlayerMovement = defineSystem('player.movement', {
  query: [Player, Transform3D],
  net: 'predicted',              // server runs it for everyone; each client runs it for itself
  update({ entities, inputOf, time }) {
    for (const e of entities) {
      const input = inputOf(e.read(Player).ownerId);
      // ...same code on client and server
    }
  },
});
```

```ts
netTest('two players join and see each other', async ({ net }) => {
  await net.startServer({ room: 'world', params: { slot: 'mp' } });
  const [ana, bia] = await net.spawnClients(2, { names: ['ana', 'bia'] });
  await net.step(40);
  for (const c of [ana, bia]) expect(c.world.query(Player)).toHaveLength(2);
});
```

---

## Example projects

These are complete reference projects that follow RFC-001. They don't run yet.

- [`examples/projects/voxel-sandbox`](examples/projects/voxel-sandbox): the main example. It's an original block-building sandbox: 3D, multiplayer with an authoritative server, single-player on a local server, chunk meshing in workers, resources, versioned world saves, menus and net tests.
- [`examples/projects/coin-run-2d`](examples/projects/coin-run-2d): the starting point. A 2D platformer with a main menu, options, pause, save with migration, HUD, listeners and replay tests.

---

## Architecture at a glance

```text
@vibe-engine/engine         one public package, with subpaths:
  /2d /3d /ui /net /save /audio /test /workers /math /config
vibe                        CLI: create, dev, run --headless, test, replay, build, mcp
create-vibe-engine          scaffolder (npm create vibe-engine)

core (ECS, scheduler, events, scenes) ──┬── renderer-2d (PixiJS)    physics-2d (Rapier 2D)
                                        ├── renderer-3d (Babylon)   physics-3d (Rapier 3D)
runtime controller ── MCP / CLI         └── headless (Node, no DOM)
```

Libraries stay behind adapters, so the public API never exposes them. Design documents (in Portuguese) live in [`docs/`](docs/README.md):
- [developer experience](docs/01-product/developer-experience.md)
- [Core API, RFC-001](docs/03-architecture/engine-core.md)
- [feature map](docs/03-architecture/engine-feature-map.md)
- [Agent Runtime](docs/03-architecture/agent-runtime.md)
- [ADRs](docs/04-engineering/adr/)

---

## Roadmap

The backlog lives in [GitHub Issues](https://github.com/sergiobanhos/vibe-engine/issues), with one epic per phase or area. Each phase ends at a gate that must be demonstrated before the next one starts.

| Phase | Goal | Status |
|---|---|---|
| **0. Foundations** ([#10](https://github.com/sergiobanhos/vibe-engine/issues/10)) | Toolchain, 2D/3D spikes, determinism proof, license, names, Core API | ✅ done (RFC-002/003 move to Phase 2) |
| **1. Playable core 2D + 3D** ([#17](https://github.com/sergiobanhos/vibe-engine/issues/17), [#21](https://github.com/sergiobanhos/vibe-engine/issues/21), [#25](https://github.com/sergiobanhos/vibe-engine/issues/25), [#30](https://github.com/sergiobanhos/vibe-engine/issues/30)) | ECS, scenes, input, assets, UI, saves, Pixi/Babylon/Rapier adapters, 2D and 3D templates, `create` / `dev` / `run --headless` / `build` | 🚧 next |
| **2. Agent Runtime & AI playtesting** ([#35](https://github.com/sergiobanhos/vibe-engine/issues/35), [#40](https://github.com/sergiobanhos/vibe-engine/issues/40), [#45](https://github.com/sergiobanhos/vibe-engine/issues/45)) | Runtime Controller, protocol, `gameTest`, replay, MCP server, policy | planned |
| **3. Multiplayer slice** ([#46](https://github.com/sergiobanhos/vibe-engine/issues/46)) | Authoritative server, prediction/reconciliation, network emulator, 2-client tests | planned |
| **4. Web/server build & robustness** ([#47](https://github.com/sergiobanhos/vibe-engine/issues/47)) | Production web + Node server builds, self-host demo | planned |
| **5. Templates, DX & beta** ([#48](https://github.com/sergiobanhos/vibe-engine/issues/48)) | More templates and kits, richer preview, public docs | planned |
| **6. Cloud, social & desktop** ([#49](https://github.com/sergiobanhos/vibe-engine/issues/49)) | Optional hosted services, desktop app, visual editor | later |

### Next tasks (Phase 1)

**Core**
- [ ] [#12](https://github.com/sergiobanhos/vibe-engine/issues/12) ECS: components with `t.*` schema, systems with stages, fixed-tick scheduler
- [ ] [#54](https://github.com/sergiobanhos/vibe-engine/issues/54) Typed events and listeners
- [ ] [#13](https://github.com/sergiobanhos/vibe-engine/issues/13) TypeScript scenes and prefabs with stable ids
- [ ] [#14](https://github.com/sergiobanhos/vibe-engine/issues/14) Abstract input actions (keyboard and programmatic injection)
- [ ] [#55](https://github.com/sergiobanhos/vibe-engine/issues/55) Resources with ops and inspect
- [ ] [#56](https://github.com/sergiobanhos/vibe-engine/issues/56) Versioned saves with migrations
- [ ] [#57](https://github.com/sergiobanhos/vibe-engine/issues/57) Suffix discovery and `vibe.config.ts`
- [ ] [#58](https://github.com/sergiobanhos/vibe-engine/issues/58) Game UI (text, button, layout, focus, bind)
- [ ] [#59](https://github.com/sergiobanhos/vibe-engine/issues/59) Basic audio
- [ ] [#15](https://github.com/sergiobanhos/vibe-engine/issues/15) Asset registry (PNG, GLB)
- [ ] [#16](https://github.com/sergiobanhos/vibe-engine/issues/16) Verifiable client/server/shared boundary

**2D**
- [ ] [#18](https://github.com/sergiobanhos/vibe-engine/issues/18) renderer-2d and physics-2d adapters
- [ ] [#60](https://github.com/sergiobanhos/vibe-engine/issues/60) Tilemap, 2D camera, animated spritesheet
- [ ] [#19](https://github.com/sergiobanhos/vibe-engine/issues/19) 2D template
- [ ] [#20](https://github.com/sergiobanhos/vibe-engine/issues/20) 2D headless smoke test

**3D**
- [ ] [#22](https://github.com/sergiobanhos/vibe-engine/issues/22) renderer-3d and physics-3d adapters
- [ ] [#23](https://github.com/sergiobanhos/vibe-engine/issues/23) 3D template
- [ ] [#24](https://github.com/sergiobanhos/vibe-engine/issues/24) 3D headless smoke test

**CLI**
- [ ] [#26](https://github.com/sergiobanhos/vibe-engine/issues/26) `npm create vibe-engine`
- [ ] [#27](https://github.com/sergiobanhos/vibe-engine/issues/27) `vibe dev`
- [ ] [#28](https://github.com/sergiobanhos/vibe-engine/issues/28) `vibe run --headless`
- [ ] [#29](https://github.com/sergiobanhos/vibe-engine/issues/29) minimal `vibe build`

**Ongoing**
- [ ] [#7](https://github.com/sergiobanhos/vibe-engine/issues/7) Determinism on Firefox, Safari and long scenarios

---

## Repository layout

```text
packages/core     @vibe-engine/core: minimal headless World (step/observe), tested
spikes/           Phase 0 proofs: 2D (Pixi + Rapier) and 3D (Babylon + Rapier + GLB), cross-platform hash check in CI
examples/         reference projects for the target API (not runnable yet)
docs/             product, design, architecture, engineering plan, ADRs (Portuguese)
```

```bash
pnpm install
pnpm check          # typecheck + tests
node spikes/2d/src/headless.ts 600   # deterministic headless run, prints the state hash
```

You need Node ≥ 24 and pnpm 12.

## Contributing

The project is early, and design discussions happen in issues and RFCs. Read [`CLAUDE.md`](CLAUDE.md) and [`docs/README.md`](docs/README.md) first. A change to the public API goes through an RFC or ADR before it becomes code.

## License

Dual-licensed under [MIT](LICENSE-MIT) or [Apache-2.0](LICENSE-APACHE), at your option (`MIT OR Apache-2.0`). Unless you explicitly state otherwise, any contribution you submit is licensed under the same terms. See [ADR-0007](docs/04-engineering/adr/0007-license.md).
