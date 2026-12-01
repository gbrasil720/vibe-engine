# Input

One `*.input.ts` file, referenced by `input` in `vibe.config.ts`:

```ts
import { defineInput } from '@vibe-engine/core';
export default defineInput({
  move: { type: 'axis', keyboard: { negative: ['ArrowLeft', 'KeyA'], positive: ['ArrowRight', 'KeyD'] } },
  jump: { type: 'button', keyboard: ['Space', 'KeyW'] },
  aim: { type: 'vector2', pointer: { from: 'player' } },
  fire: { type: 'button', keyboard: ['KeyJ'], mouse: ['left'] },
  leave: { type: 'button', keyboard: ['Escape'], local: true },
});
```

- Types: `button`, `axis` (clamped to [-1, 1]), `vector2`, `number` (`min`/`max`).
- Bindings: `keyboard` (`KeyboardEvent.code` names), `gamepad`, `mouse: ['left' | 'middle' | 'right']` on buttons, `pointer: { from: 'player' }` on `vector2` (unit direction from that entity to the mouse, in world coordinates).
- `local: true`: not recorded and not sent to a server (menus, leaving a room).
- Sampled once per tick, before the stages (also while paused). A tap shorter than a tick becomes a `press`.

Reading, in a system: `input.down('jump')`, `pressed`, `released`, `axis('move')`, `vector('aim')`, `number(...)`. For several players: `inputOf(playerId)`. The single-player id is `LOCAL_PLAYER` (`'local'`).

Writing (tests, tools): `world.input.set(action, value, player?)`, `world.input.press(action)` (down for exactly one tick). `world.input.recorded()` returns the changes per tick; `world.input.schedule(recording)` replays them with the same hash.

In `gameTest`: `game.input.press`, `set`, `hold(action, value, { frames } | { until, maxFrames })`. From the CLI: `vibe session input jump --press`, `vibe run --inputs file.json`.

Keys typed into a UI text field never reach game input.
