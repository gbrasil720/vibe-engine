# Testing, runs, replay and live sessions

Prove behavior with state and events. Screenshots only add to that.

## gameTest

`tests/**/*.test.ts`, on `node:test`, with `node:assert`:

```ts
import assert from 'node:assert/strict';
import { gameTest } from '@vibe-engine/cli/test';
import { Grounded } from '@vibe-engine/2d';
import { PlayerJumped } from '../src/events/gameplay.events.ts';

gameTest('jump lands', async ({ game }) => {
  await game.start({ scene: 'level-1', seed: 1 }); // paused at tick 0
  game.input.press('jump');
  game.step(10);
  assert.equal(game.events(PlayerJumped).length, 1);
  game.until(() => game.entity('player').has(Grounded), { maxFrames: 120 });
});
```

- `gameTest(name, fn, { root?, timeout?, skip?, only? })`; the project is found by walking up to `vibe.config.ts`.
- `game.start({ scene?, seed?, saves? })` (default: `startScene`, seed 1). Nothing moves without `step(n)`, `until(pred, { maxFrames })` or `input.hold(action, value, { frames } | { until, maxFrames })`.
- `game.input.set/press/hold`, `game.entity(id)`, `game.events(def | name)` (since `start`, with `frame`, `name`, `payload`), `game.world` (`world.ui.click(...)`, `world.observe(...)`).
- A failure message includes the tick, scene, seed, last 5 inputs and last 5 events.
- Lower level: `openScene(root, { scene, seed, saves })` from `@vibe-engine/cli` returns a `World` (used for multiplayer tests, see `multiplayer`).

## CLI

| Command | Does |
|---|---|
| `vibe test [filter] [--name <regex>]` | runs `tests/**/*.test.ts` in parallel; `tests-failed` with the report in `detail` |
| `vibe run --headless --scene <id> --frames N [--seed] [--inputs file] [--save-dir dir]` | one run; prints event counts, entities and the state hash |
| `vibe runs` | lists `.vibe/runs/<runId>/` (`run.json`, `events.ndjson`, `logs.ndjson`, `inputs.json`, `trace.json`, `assertions.json`) |
| `vibe replay <runId>` | same scene, seed and inputs with the current code; `replay-diverged` at the first different tick, with the field diff |
| `vibe screenshot --scene <id> --frames N [--compare ref.png] [--tolerance] [--update]` | PNG of an exact tick (needs Playwright + Chromium); `screenshot-mismatch` writes `diff.png` |
| `vibe check` | TypeScript errors (file:line:column), scenes (setup + 1 tick each), ids, assets, shaders, client/server boundary |

## Live sessions

A background process, paused at tick 0:

- `vibe session start [--scene <id>] [--seed 1]` → session id.
- `vibe session step 60`, `pause`, `resume`, `reset`, `stop`, `save` (writes a run).
- `vibe session input jump --press` (or `move 1 --frames 30`, `--at <tick>`, `--file inputs.json`).
- `vibe session status`, `inspect <entity> [--components A,B]`, `query --with A,B`, `events --since N --filter 'physics.*'`, `state`, `list`.
- With several sessions open, add `--session <id>`; `--revision <n>` refuses to act on a state you have not seen.

Use `--json` on every command for structured output (`"schema": "vibe.cli/1"`).
