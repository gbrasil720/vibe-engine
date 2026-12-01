# vibe-engine

**An open-source TypeScript game engine that is code-first, headless-first and AI-native.**

You write your game as plain TypeScript. Every game also runs without a screen, so it can be tested like any other software. An AI agent can create, run, play, inspect, test, fix and build that game through the `vibe` CLI (and the same commands over MCP, for agents without a shell). No visual editor is required.

> **Status: pre-alpha.** Phase 0 (foundations) is done. The Core API is specified in [RFC-001](docs/03-architecture/engine-core.md), and Phase 1 implementation is starting. The code samples below show the **target API** from RFC-001 and the example projects. They don't run yet. Follow the [roadmap](#roadmap) to see what exists today.

---

## What it is

| | |
|---|---|
| **Code is the source of truth** | Scenes, prefabs, components, systems, UI and saves are all `.ts` files. Diffs are readable, reviews are normal, and Git works the way it always does. There is no binary scene format. |
| **Headless-first** | The simulation runs in Node with no DOM, canvas or GPU. Tests, CI, dedicated servers and agents all run the exact same game code. |
| **Deterministic by tick** | Fixed timestep, seeded randomness and per-tick input. The same seed, scene and inputs give the same state hash. We measured this across macOS arm64 (Node and Chrome) and Linux x86_64 ([ADR-0006](docs/04-engineering/adr/0006-render-physics-adapters.md)). |
| **AI-native** | The `vibe` CLI lets agents run live sessions, step ticks, send input, inspect entities and events, run tests and build. Each answer comes back as versioned JSON, not as a guess from a screenshot. The same commands are available over MCP for agents without a shell. |
| **2D and 3D** | One shared core (ECS, scenes, events, input, tests, networking) with renderer and physics adapters: PixiJS for 2D, Babylon.js for 3D, Rapier (deterministic build) for physics. |
| **Multiplayer built in** | The server is authoritative. The same shared systems run on client and server, with prediction and reconciliation. Single-player runs the same code on a local server. |
| **AI asset generation (planned)** | `vibe gen` creates sprites, textures, 3D models, sound effects, music and voice through swappable providers (Tripo, ElevenLabs, image models...). Results land in `assets/` as normal files, with provenance, cost and license recorded. Nothing calls a provider at runtime. |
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

For a closer comparison with Phaser, Godot and ForgeAX (another AI-native TypeScript engine), including what we adopted from them and where we don't compete, see [docs/01-product/landscape.md](docs/01-product/landscape.md).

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

Any entity with a `Patrol` component patrols, whether it's a slime or a moving platform. Behavior comes from composition, not inheritance. New to ECS, or coming from Unity? See [how the game model works](#how-the-game-model-works-ecs-and-why).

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

### Agents work the same loop, through the CLI

```text
you   › the slime walks through the wall at the end of its patrol

agent $ vibe session start --scene level-1 --seed 1 --headless   → session s_31
agent $ vibe session step s_31 600
agent $ vibe session inspect s_31 slime-2 --components Transform2D,Patrol
        → x: 694.2 (toX: 680), direction: 1   ← past the limit
agent   writes a failing test: "slime never leaves its patrol range"
agent   fixes patrol.system.ts
agent $ vibe test        → 7/7 passing (run r_a91e)
```

Every generated project comes with an `AGENTS.md` that teaches agents the whole engine:
- the ECS model and how it maps from Unity;
- file suffixes, stages and the tick;
- the determinism rules and the TDD loop.

The full engine docs ship inside the installed package (`node_modules/@vibe-engine/engine/docs/`), so agents read the API for the exact version they're using, not from memory. `CLAUDE.md` imports `AGENTS.md`; Codex and Cursor read it directly. See [`templates/agents/AGENTS.engine.md`](templates/agents/AGENTS.engine.md).

### Generate assets with AI (planned)

```bash
vibe gen sprite "green slime, idle and walk, 4 frames each" --style pixel-16 --out sprites/slime
vibe gen model  "low-poly wooden crate" --style lowpoly --out models/crate
vibe gen sfx    "coin pickup, bright, short" --variants 3 --out audio/coin
vibe gen music  "calm exploration loop, 90 bpm" --loop --seconds 60 --out audio/music/explore
```

```text
1/3  concepts   4 images (cheap, fast) → preview
2/3  pick       ◇ Which concept?  ○ 1  ● 2  ○ 3  ○ 4  ○ 4 more  ○ edit prompt
3/3  3D model   image → 3D from concept 2
✔ assets/models/crate.glb        1.8k tris · 212 KB
✔ assets/models/crate.meta.json  provider · prompt · style · chosen concept · cost · license
  use: Model({ asset: 'models/crate' })
```

- **3D starts from an image you picked.** `vibe gen model` first makes cheap concept images. You pick one, and only then is the expensive image-to-3D step run. Use `--from my-drawing.png` to start from your own art, or `--direct` for straight text-to-3D. Jobs can be resumed (`vibe gen pick <job> 2`), and the model's metadata links back to its concept.

- **Providers are adapters.** You ask for a kind of asset; `vibe.config.ts` picks the provider. Swap one without touching the game.
- **Styles keep things consistent.** A `*.style.ts` file holds the prompt, palette and references, so every sprite looks like it belongs to the same game.
- **The engine does the cleanup**, whatever the provider: slicing spritesheets, palette quantization, GLB scale/pivot/decimation, audio loudness and loop points.
- **Safe for agents.** Generation needs the `generate:assets` capability and stays within a budget. `--dry-run` estimates cost, and API keys never reach the game bundle.
- **Works with no keys.** The built-in `placeholder` provider makes simple shapes and tones offline, so templates and tests never depend on a paid service.

**Setup in one command:**

```text
$ vibe gen setup
◇ What do you want to generate?   ◼ Sprites  ◼ Textures  ◼ 3D models  ◼ Sound effects  ◻ Music  ◻ Voice
◇ 3D models: which provider?      ● tripo  ○ meshy  ○ placeholder (offline)
◇ Sound effects: which provider?  ● elevenlabs  ○ placeholder (offline)
◇ Install adapters?               @vibe-engine/gen-tripo  @vibe-engine/gen-elevenlabs …
◇ tripo API key                   ••••••••   store in: ● OS keychain  ○ .env.local
◇ Daily budget (US$)              5
✔ connection test: tripo ok · elevenlabs ok
```

You can also set it up step by step:
1. Create an API key with the provider.
2. Install the adapter: `pnpm add -D @vibe-engine/gen-<provider>`.
3. Store the key in `VIBE_GEN_<PROVIDER>_KEY`, in `.env.local` or with `vibe gen keys set <provider>`.
4. Map the asset kind to the provider: `vibe gen use model3d tripo`.
5. Check everything with `vibe gen doctor`.

Teammates without keys can still play, test and build, because the generated assets are committed.

See [RFC-005](docs/03-architecture/ai-asset-generation.md).

### Run it without a screen

```text
$ vibe run --headless --scene level-1 --frames 600 --inputs tests/fixtures/speedrun.inputs.json --json
{
  "schema": "vibe.cli/1", "command": "run",
  "runId": "r_77d1a0c2", "scene": "level-1", "seed": 1, "frames": 600, "simTimeMs": 10000, "hash": "fb423bce",
  "events": { "coin.collected": 6, "player.jumped": 4, "physics.collision-enter": 9 },
  "entities": { "player": { "Transform2D": { "x": 702.5, "y": 232, "rotation": 0, "scaleX": 1, "scaleY": 1 } } },
  "metrics": { "tickMs": { "p50": 0.04, "p95": 0.19, "max": 1.2 } }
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

## How the game model works (ECS), and why

vibe-engine uses an **Entity Component System** (ECS). If you're coming from Unity's `MonoBehaviour`, this is the biggest mental shift, so here it is in plain terms.

### The three pieces

- **Entity:** just a stable id (`player`, `slime-1`, `crate-1`). It has no code and no data of its own.
- **Component:** plain data with a schema (`Health { current, max }`, `Patrol { fromX, toX }`). It has no logic.
- **System:** one rule of the game. Every tick it runs once over **every** entity that has the components it asks for.

```ts
export const PatrolSystem = defineSystem('enemy.patrol', {
  query: [Patrol, Transform2D, RigidBody2D],   // "everything that has these three"
  update({ entities }) {                       // e.g. [slime-1, slime-2]
    for (const e of entities) { /* move each one between its own fromX and toX */ }
  },
});
```

There is no "patrol system for slime-1". There is one patrol **rule**, and it applies to anything that has `Patrol`, whether it's a slime or a moving platform. Spawn a new entity with `Patrol` and it's included on the next tick. Remove the component and it stops patrolling.

### Picture it

**Traditional (Unity `MonoBehaviour`):** every object carries its own scripts, and each script holds both state and logic.

```mermaid
flowchart LR
  subgraph P["GameObject: player"]
    P1["PlayerMovement.cs<br/>speed, velocity<br/>Update()"]
    P2["PlayerHealth.cs<br/>hp = 3<br/>TakeDamage()"]
  end
  subgraph S["GameObject: slime-1"]
    S1["Patrol.cs<br/>fromX, toX, direction<br/>Update()"]
    S2["EnemyHealth.cs<br/>hp = 1<br/>TakeDamage()"]
  end
  subgraph C["GameObject: crate-1"]
    C1["Breakable.cs<br/>hp = 2<br/>Hit()"]
  end
```

**ECS (vibe-engine):** entities are just ids with data. The rules live apart from them, and each rule runs over every entity that has the data it needs.

```mermaid
flowchart LR
  subgraph DATA["Entities (data only)"]
    direction TB
    P["player<br/>Transform · RigidBody · Player · Health"]
    S["slime-1<br/>Transform · RigidBody · Patrol · Health · Loot"]
    C["crate-1<br/>Transform · Health · Loot"]
  end
  subgraph RULES["Systems and listeners (logic only)"]
    direction TB
    R1["PlayerController<br/>query: Player, RigidBody"]
    R2["PatrolSystem<br/>query: Patrol, RigidBody"]
    R3["DamageSystem<br/>query: Health"]
    R4["DropLoot<br/>on Died, has Loot"]
  end
  R1 --> P
  R2 --> S
  R3 --> P
  R3 --> S
  R3 --> C
  R4 --> S
  R4 --> C
```

The same idea as a grid. Rows are entities, columns are components, and each system runs over the rows that have all of its columns:

| Entity | Transform | RigidBody | Player | Patrol | Health | Loot |
|---|:---:|:---:|:---:|:---:|:---:|:---:|
| `player` | ● | ● | ● | | ● | |
| `slime-1` | ● | ● | | ● | ● | ● |
| `slime-2` | ● | ● | | ● | ● | ● |
| `crate-1` | ● | | | | ● | ● |
| **PlayerController** needs | ● | ● | ● | | | |
| **PatrolSystem** needs | ● | ● | | ● | | |
| **DamageSystem** needs | | | | | ● | |

- PlayerController runs on `player`.
- PatrolSystem runs on `slime-1` and `slime-2`.
- DamageSystem runs on all four.

To give the crate a patrol, add a `RigidBody` and a `Patrol` to its row. No new code needed.

### Example: health and death

Think in **rules**, not in objects. "Damage reduces health" is one rule, so it's one system. "Whatever dies drops loot" is another rule, so it's another listener. The player, a slime and a breakable crate all go through the same rules:

```ts
export const Health = defineComponent('Health', { current: t.number({ default: 3 }), max: t.number({ default: 3 }) });

export const DamageSystem = defineSystem('combat.damage', {
  stage: 'postPhysics',
  reads: [DamageRequested],
  update({ world, events, emit }) {
    for (const hit of events.read(DamageRequested)) {
      const target = world.entity(hit.target);
      if (!target.has(Health)) continue;
      const hp = target.write(Health);
      hp.current = Math.max(0, hp.current - hit.amount);
      if (hp.current === 0) emit(Died, { entity: hit.target, by: hit.by });
    }
  },
});

// What happens after death depends on what the entity *has*:
export const DeathRules = defineListener('combat.death-rules', (on) => {
  on(Died, ({ entity }, { world, scene }) => {
    if (world.entity(entity).has(Player)) scene.restart({ delay: { seconds: 2 } });
    else world.despawn(entity);
  });
});
```

```ts
spawn('player',  [...player({ x: 32, y: 220 }), Health({ current: 3 })]);
spawn('slime-1', [...slime({ fromX: 260, toX: 360, y: 232 }), Health({ current: 1 }), Loot({})]);
spawn('crate-1', [...crate({ x: 400, y: 232 }), Health({ current: 2 }), Loot({})]);   // breakable, no new code
```

### Coming from Unity

| Unity (`MonoBehaviour`) | vibe-engine (ECS) |
|---|---|
| `PlayerHealth.cs` and `EnemyHealth.cs`, each with `TakeDamage()` | one `Health` component (data) and one `DamageSystem` (rule) for everyone |
| state lives inside the script (`this.hp`, `this.timer`, coroutines) | state lives only in components, with a schema |
| `if (hp <= 0) Destroy(gameObject)` inside the script | a `Died` event, with listeners that decide what happens |
| different behavior means a different class or inheritance | different behavior means a different combination of components |
| one `Update()` per object | one `update` per rule, over all matching entities |

### Why ECS and not the Unity model

The engine promises four things: it runs without a screen, it's deterministic, agents can inspect it, and it has authoritative multiplayer. All four depend on one condition: **the whole game state must be plain data in a place the engine can see.** With `MonoBehaviour`s, state is scattered inside objects (private fields, closures, coroutines), and the engine can't see into them.

| Promise | State in components (ECS) | State inside scripts |
|---|---|---|
| Agents inspect the game | `entity_inspect slime-2` returns all of its data, typed | needs reflection; private fields and closures stay hidden |
| Deterministic replay and tests | state + per-tick inputs give the same result, and the hash proves it | coroutines, timers and the order of `Update()` calls break this easily |
| Snapshots, saves, hot reload | serializing means copying the components | every script has to save and restore itself |
| Multiplayer | the engine replicates fields marked `net`, and rolls back and replays them for prediction | every script hand-writes its own sync |
| Same code on the server | render-only systems just don't run headless | logic and visuals tend to share one script |

This isn't a new idea. Unity built DOTS/ECS, Bevy is ECS throughout, and the Overwatch team has talked publicly about using ECS for netcode with prediction and replay.

### The honest trade-offs

- **It feels less natural at first.** "An object that knows how to move" is more intuitive than "data here, rule there".
- **One-off logic is wordier.** A boss with unique phases needs a component and a system for something that exists once.
- **"Everything the slime does" lives in several files:** every system that queries `Patrol`, `Hazard`, `Health` and so on.

We plan to reduce these costs in two ways:

1. **Tooling.** `vibe info` and the preview will show, for each entity, which systems and listeners touch it.
2. **Colocated behavior ([#64](https://github.com/sergiobanhos/vibe-engine/issues/64)), planned right after the core ECS works.** It's a thin layer on top of systems, so you can write Unity-style code next to the data:

   ```ts
   export const Patrol = defineComponent('Patrol', { fromX: t.number(), toX: t.number(), direction: t.enum([-1, 1], { default: 1 }) }, {
     fixedUpdate(self, e) {
       const { x } = e.read(Transform2D);
       if (x <= self.fromX) self.direction = 1;
       if (x >= self.toX) self.direction = -1;
     },
   });
   ```

   Under the hood this becomes a system with `query: [Patrol]`, so replay, networking and inspection keep working. One rule doesn't bend: **state lives only in component fields**, never in a hidden `this.something`.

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
runtime controller ── CLI (+MCP)        └── headless (Node, no DOM)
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
| **2. Agent Runtime & AI playtesting** ([#35](https://github.com/sergiobanhos/vibe-engine/issues/35), [#40](https://github.com/sergiobanhos/vibe-engine/issues/40), [#45](https://github.com/sergiobanhos/vibe-engine/issues/45)) | Runtime Controller, `vibe session` CLI, `gameTest`, replay, MCP adapter, policy | planned |
| **3. Multiplayer slice** ([#46](https://github.com/sergiobanhos/vibe-engine/issues/46)) | Authoritative server, prediction/reconciliation, network emulator, 2-client tests | planned |
| **4. Web/server build & robustness** ([#47](https://github.com/sergiobanhos/vibe-engine/issues/47)) | Production web + Node server builds, self-host demo | planned |
| **AI asset generation** ([#70](https://github.com/sergiobanhos/vibe-engine/issues/70)) | `vibe gen` with provider adapters, styles, post-processing, provenance ([RFC-005](docs/03-architecture/ai-asset-generation.md)) | first slice after Phase 2 |
| **5. Templates, DX & beta** ([#48](https://github.com/sergiobanhos/vibe-engine/issues/48)) | More templates and kits, richer preview, public docs | planned |
| **6. Cloud, social & desktop** ([#49](https://github.com/sergiobanhos/vibe-engine/issues/49)) | Optional hosted services, desktop app, visual editor | later |

### Next tasks (Phase 1)

**Core**
- [x] [#12](https://github.com/sergiobanhos/vibe-engine/issues/12) ECS: components with `t.*` schema, systems with stages, fixed-tick scheduler
- [x] [#85](https://github.com/sergiobanhos/vibe-engine/issues/85) World poisoned after an exception in a system
- [ ] [#64](https://github.com/sergiobanhos/vibe-engine/issues/64) Colocated behavior on components (sugar over systems)
- [x] [#54](https://github.com/sergiobanhos/vibe-engine/issues/54) Typed events and listeners
- [x] [#13](https://github.com/sergiobanhos/vibe-engine/issues/13) TypeScript scenes and prefabs with stable ids
- [x] [#14](https://github.com/sergiobanhos/vibe-engine/issues/14) Abstract input actions (keyboard and programmatic injection)
- [x] [#55](https://github.com/sergiobanhos/vibe-engine/issues/55) Resources with ops and inspect
- [x] [#56](https://github.com/sergiobanhos/vibe-engine/issues/56) Versioned saves with migrations
- [x] [#57](https://github.com/sergiobanhos/vibe-engine/issues/57) Suffix discovery and `vibe.config.ts`
- [x] [#58](https://github.com/sergiobanhos/vibe-engine/issues/58) Game UI (text, button, layout, focus, bind)
- [x] [#59](https://github.com/sergiobanhos/vibe-engine/issues/59) Basic audio
- [x] [#15](https://github.com/sergiobanhos/vibe-engine/issues/15) Asset registry (PNG, GLB)
- [x] [#16](https://github.com/sergiobanhos/vibe-engine/issues/16) Verifiable client/server/shared boundary

**2D**
- [x] [#18](https://github.com/sergiobanhos/vibe-engine/issues/18) renderer-2d and physics-2d adapters
- [x] [#111](https://github.com/sergiobanhos/vibe-engine/issues/111) Text maps (`defineMap`, 2D now, 3D layers) and `vibe map`
- [x] [#60](https://github.com/sergiobanhos/vibe-engine/issues/60) Tilemap, 2D camera, animated spritesheet
- [x] [#19](https://github.com/sergiobanhos/vibe-engine/issues/19) 2D template
- [x] [#20](https://github.com/sergiobanhos/vibe-engine/issues/20) 2D headless smoke test

**3D**
- [x] [#22](https://github.com/sergiobanhos/vibe-engine/issues/22) renderer-3d and physics-3d adapters
- [ ] [#81](https://github.com/sergiobanhos/vibe-engine/issues/81) GLB animation clips (play, stop, crossfade)
- [x] [#23](https://github.com/sergiobanhos/vibe-engine/issues/23) 3D template
- [x] [#24](https://github.com/sergiobanhos/vibe-engine/issues/24) 3D headless smoke test

**CLI**
- [x] [#26](https://github.com/sergiobanhos/vibe-engine/issues/26) `vibe create` (the `npm create vibe-engine` wrapper comes with the npm release)
- [x] [#84](https://github.com/sergiobanhos/vibe-engine/issues/84) `vibe help --tree --json` and the CLI error model
- [ ] [#67](https://github.com/sergiobanhos/vibe-engine/issues/67) Agent context in generated projects (AGENTS.md, docs shipped in the package, `vibe agents update`)
- [x] [#27](https://github.com/sergiobanhos/vibe-engine/issues/27) `vibe dev`
- [x] [#28](https://github.com/sergiobanhos/vibe-engine/issues/28) `vibe run --headless`
- [x] [#29](https://github.com/sergiobanhos/vibe-engine/issues/29) minimal `vibe build`

**Ongoing**
- [ ] [#7](https://github.com/sergiobanhos/vibe-engine/issues/7) Determinism on Firefox, Safari and long scenarios

---

## Repository layout

```text
packages/         @vibe-engine/*: core, 2d, 3d, renderer-2d, renderer-3d, net, web, cli
templates/        starter games used by `vibe create` (each has its own tests)
spikes/           Phase 0 proofs: 2D (Pixi + Rapier) and 3D (Babylon + Rapier + GLB), cross-platform hash check in CI
examples/         reference projects for the target API (not runnable yet)
docs/             product, design, architecture, engineering plan, ADRs (Portuguese)
```

## Development

You need Node ≥ 24 and pnpm 12.

```bash
pnpm install
pnpm typecheck      # tsc strict, no emit
pnpm lint           # Biome, lint only (no formatter)
pnpm test           # node:test over packages/*/test and templates/*/tests
pnpm check          # typecheck + lint + tests + agent-file sync (what CI runs)
pnpm vibe --help    # the CLI from source
node spikes/2d/src/headless.ts 600   # deterministic headless run, prints the state hash
```

## Contributing

The project is early, and design discussions happen in issues and RFCs. Read [`CLAUDE.md`](CLAUDE.md) and [`docs/README.md`](docs/README.md) first. A change to the public API goes through an RFC or ADR before it becomes code.

## License

Dual-licensed under [MIT](LICENSE-MIT) or [Apache-2.0](LICENSE-APACHE), at your option (`MIT OR Apache-2.0`). Unless you explicitly state otherwise, any contribution you submit is licensed under the same terms. See [ADR-0007](docs/04-engineering/adr/0007-license.md).
