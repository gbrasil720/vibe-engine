# Scenes, prefabs, states and text maps

## Scenes

`src/**/<id>.scene.ts`, discovered automatically; the id is the file name.

```ts
import { defineScene } from '@vibe-engine/core';
export default defineScene({
  systems: [PlayerController, DamageSystem],
  listeners: [OnDeath],
  next: 'level-2',
  music: 'audio/theme',
  setup({ world, spawn, params, resource, saves, random }) {
    spawn('player', [Transform2D({ x: 32, y: 64 }), Health({ hp: 3 })]);
  },
});
```

- `setup` runs before the first tick and may be async.
- `ctx.scene.go(id, { params, delay })` / `restart({ delay })`: the change happens at the end of the tick and destroys the previous scene's entities, states, systems, listeners and resources. Two changes in one tick is an error.
- `params` carry data across scenes (lives, score).
- A duplicate entity id points at the `spawn` line.

## Prefabs

```ts
export const Coin = definePrefab('coin', (p: { x: number; y: number }) => [Transform2D(p), Sprite({ asset: 'sprites/coin' })]);
world.spawn('coin-1', Coin({ x: 10, y: 20 }));
```

A prefab returns a component array (compose with `...`) or `{ components, children }`; children spawn as `parent/name`. Prefabs are used by import (`*.prefab.ts`, `*.ui.ts`).

## States

`defineState(id, { onEnter, onExit })`; `ctx.state.enter(S)`, `exit(S)`, `active(S)`, applied at the end of the stage. `spawn(id, comps, { scope: S })` despawns when the state exits; `when: [S]` on a system runs it only while the state is active.

## Text maps

`src/**/*.map.ts`, discovered automatically:

```ts
export default defineMap('level-1', {
  legend: { '#': 'ground', 'o': 'coin', 'P': 'player', '.': 'empty' },
  rows: [
    '.....o....',
    '..P.......',
    '##########',
  ],
  needsBelow: { player: ['ground'] },
  exactly: { player: 1 },
});
```

- `layers` instead of `rows` stacks layers bottom to top (3D).
- Problems (unknown character, uneven rows, nothing below, wrong count) fail at definition with row, column and file.
- Queries: `at`, `kind`, `is`, `cells(name | chars)`, `runs`, `neighbors`, `toString()` (with a ruler).
- 2D: `tilemapFromGrid(map, { tileset, tileWidth, layers: { name: { match, tiles, collides, indestructible } } })`, with `tiles` fixed, by name or `autotile({ alone, top, middle, bottom })` / `edges`; plus `cellCenter` and `standingY`.
- 3D: `blockGridFromMap(map, { blocks })`, `cellCenter3D`, `standingY3D` (top view: first row = far, +z).
- `vibe map show <id>` prints a map with coordinates; `vibe map check` validates every map.
