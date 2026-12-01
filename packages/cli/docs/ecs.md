# ECS: entities, components, systems, events

Package: `@vibe-engine/core`.

## Entities and components

An entity is a stable string id (`player`, `slime-1`) with no code. Children are `parent/name` and leave with the parent.

```ts
// src/components/health.component.ts
import { defineComponent, t } from '@vibe-engine/core';
export const Health = defineComponent('Health', {
  hp: t.int({ default: 3, min: 0 }),
  max: t.int({ default: 3, min: 1 }),
});
```

Field types: `t.number`, `t.int`, `t.boolean`, `t.string`, `t.enum`, `t.vec2`, `t.vec3`, `t.quat`, `t.color`, `t.entity`, `t.asset(kind)`, `t.array`, `t.record`, `t.object`, `t.optional`. Common options: `default`, `min`, `max`, `maxLength`, `unit`, `doc`. Writes are validated: an invalid value fails naming the system, entity and field (`system 'combat.damage' wrote invalid Health on 'player': ...`). `vibe info --component Health` prints the schema.

`EntityRef`: `read(C)` (read-only), `write(C)` (mutable, traced), `has`, `add`, `remove`, `child`, `spawnChild`, `show`, `hide`, `visible`.

## Systems

```ts
// src/systems/damage.system.ts
import { defineSystem } from '@vibe-engine/core';
export const DamageSystem = defineSystem('combat.damage', {
  stage: 'postPhysics',
  query: [Health],
  reads: [Hit],
  update({ entities, events, emit }) {
    for (const hit of events.read(Hit)) { /* ... */ }
  },
});
```

Spec keys: `stage`, `query`, `optional` (components that may be missing), `reads` (events), `after`, `before`, `every` (ticks or seconds), `when` (states), `net`, `update`. A system runs only if a scene lists it.

Per tick: input and UI events → `fixedUpdate` (default; input → movement, AI) → physics → `postPhysics` (contacts, damage, rules) → `update` (game flow, menus, HUD, saves) → scene change and saves. The `render` stage is accepted but does not run yet. Order inside a stage is the scene's `systems` list, adjusted by `after`/`before` (cycles and unknown ids are errors).

`spawn`, `despawn`, `add` and `remove` apply at the end of the stage, after that stage's listeners. `write` applies immediately. `world.pause()` freezes `fixedUpdate`, physics and `postPhysics`; `update` keeps running.

### The context

`update({ world, entities, events, emit, scene, state, input, inputOf, localPlayer, audio, hitStop, resource, saves, time, random })`

- `world.entity(id)`, `world.exists(id)`, `world.spawn(id, [components], { scope?, hidden? })`, `world.despawn(id)`, `world.query(...C)`.
- `time.dt`, `time.elapsed`, `time.sinceLastRun` (seconds), `time.tick`.
- `random.int/float/pick/shuffle/id`: seeded per session + system + tick.
- `scene.go(id, { params, delay })`, `scene.restart({ delay })`, `scene.next`, `scene.params`.
- `input` is the local player; `inputOf(playerId)` for systems that run for several players; `localPlayer` is this process's player id.
- `hitStop(ticks)` freezes the simulation stages for N ticks (replays reproduce it).

## Events and listeners

```ts
export const Died = defineEvent<{ entity: string; by?: string }>('combat.died');      // *.events.ts
export const OnDeath = defineListener('combat.on-death', (on) => {                     // *.listener.ts
  on(Died, ({ entity }, { world }) => { if (world.exists(entity)) world.despawn(entity); });
});
```

- `emit(Event, payload)`: the payload must be plain JSON.
- `events.read(E)` returns the payloads since this system last ran (needs `reads: [E]`; works with `every`).
- Listeners run at the end of the stage, in a fixed order, before structural commands. Events emitted by listeners are handled in the same pass; a chain deeper than 8 is an error. Listeners run only if the scene lists them.
- Events are not part of the state hash.

## Resources

Global state that is not an entity (`*.resource.ts`):

```ts
export const Economy = defineResource('Economy', {
  create: () => ({ gold: 0 }),
  ops: { earn: (s, n: number) => { s.gold += n; } },
  inspect: (s) => s,
});
// in a system: resource(Economy).ops.earn(5); resource(Economy).gold
```

Reads are free; writes only through `ops` (each op emits `resource.op`). Changing scene discards resources.

## Hard rules

1. State lives only in components and resources (no module-level mutable state, no closures holding state).
2. Simulation code is deterministic: no `Math.random`, `Date.now`, `performance.now`, `new Date()`, `setTimeout`, `fetch`. Use `random` and `time`.
3. Systems and listeners are synchronous. Only scene `setup` may be async.
4. Components and events are JSON: no functions, classes, `Map`, `Set`, `Date`. Refer to entities by id.
5. Never rename ids that saves or replays depend on.

An exception inside a system poisons the world: the next `step` fails with `world-poisoned`, and the error points at the game file.
