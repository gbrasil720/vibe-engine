# Physics and spatial queries

Physics is on by default with the adapter of `dimension` (`physics: false` in `vibe.config.ts` turns it off; `physics: { gravity: [0, 900] }` sets gravity). It runs between `fixedUpdate` and `postPhysics`, is deterministic, and works headless.

## 2D (`@vibe-engine/2d`, pixels, y down, radians)

- `Transform2D({ x, y, rotation, scaleX, scaleY })`.
- `RigidBody2D({ type: 'dynamic' | 'kinematic' | 'fixed', velocity, angularVelocity, gravityScale, lockRotation, ccd })`. Systems write `velocity`; physics updates the transform after the step.
- `Collider2D.box({ width, height })`, `.circle({ radius })`, `.capsule({ height, radius })`, with `offset`, `trigger`, `friction`, `restitution`, `density`. One collider per entity.
- `Grounded`: a tag physics adds and removes while the body stands on something solid.
- A `Tilemap` with colliding layers becomes one fixed body whose collider is the outline of the solid area (nothing snags on tile seams).

## 3D (`@vibe-engine/3d`, meters, y up, quaternions)

`Transform3D({ position, rotation, scale })`, `RigidBody3D` (same fields as 2D, vectors in 3D), `Collider3D.box({ size })`, `.sphere({ radius })`, `.capsule({ radius, height })`, `Grounded3D`, and `BlockGrid` (the 3D tilemap).

## Contact events

`TriggerEnter`, `TriggerExit`, `CollisionEnter` (with `normal`), `CollisionExit`, payload `{ a, b }` (entity ids); same ids in 2D and 3D (`physics.trigger-enter`, ...). Read them in a `postPhysics` system with `reads: [TriggerEnter]`. `pairWith(world, hit, Component)` returns `[side with the component, other side]` or `null`.

## Instant queries

Call them inside a system; they read components, not the physics engine, so they work the same on client and server.

- `raycast(world, { from, dir, range, ignore?, filter?, by?, key? })` → hits with `entity`, `point`, `distance`, `normal`.
- `overlap(world, { at, radius, dir?, angle?, walls?, by? })` → entities in a circle or arc (`walls` default true: a wall between blocks).
- 3D: `raycast3D`, `overlap3D`.
- `by: playerId` when a player's action causes it (hitscan, melee): in multiplayer the server accepts what that player saw, within limits (see `multiplayer`). Leave it out for things nobody aims (explosions, AI sight).
- Projectiles: instead of triggers, sweep each tick with `raycast({ from, dir: velocity, range: speed * dt, by: owner, key: bulletId })`.
- `shownPosition(world, id)`: where the player sees the entity (use it for effects).

## Destructible tilemaps (2D)

`destroyTiles(mapEntity, { x, y, radius, layers? }, emit?)` removes the tiles whose center is within `radius` px, bumps `Tilemap.version` (only touched 32×32 chunks are rebuilt) and, with `emit`, emits `TilesDestroyed` (`tiles.destroyed`, `{ map, x, y, radius, cells }`). Layers listed in `Tilemap.indestructible` (`indestructible: true` in `tilemapFromGrid`) are kept. Autotile of the neighbors is not recomputed.
