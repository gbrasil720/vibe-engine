# Graphics: sprites, tilemaps, cameras, particles, 3D

Visual components are plain state: systems write them headless and the renderer (`@vibe-engine/renderer-2d` on Pixi, `@vibe-engine/renderer-3d` on Babylon) only reads. `vibe dev` picks the renderer from `dimension`. Positions are interpolated between ticks.

## 2D (`@vibe-engine/2d`)

- `Sprite({ asset, color, width, height, anchor, flipX, alpha, layer, frame, animation })`. No `asset` = a colored rectangle. `asset` is an asset id (`'sprites/coin'`).
- Sprite sheets: a `.meta.json` next to the image, `{ "frame": { "width", "height", "spacing?", "margin?" }, "animations": { "walk": { "frames": [..], "fps": 10, "loop": true } } }`. `frame` shows a fixed frame; setting `animation` (by name) restarts it. The animation name is state; the shown frame is chosen at render time.
- `Tilemap({ tileset, tileWidth, tileHeight, width, height, layers: [{ name, tiles, collides, z }], version, indestructible })`, origin at its `Transform2D`. Usually built with `tilemapFromGrid` (see `scenes`) or `tilemapFromTiled(json, { tileset, collides })`. `tileAt(map, layer, cx, cy)`. Bump `version` after changing tiles at runtime.
- `Camera2D({ follow, zoom, offset, deadzone, smoothing, lookahead, bounds })` (local to each client in multiplayer).
- `Label2D({ text, offset, size, color, background, owner })`: text that follows the entity; it is state, so assert it.

## Juice

- `emit(CameraShake, { amount, seconds })`: visual only, the event stays in the log.
- `hitStop(ticks)` in a system or listener freezes the simulation briefly (see `ecs`).
- Squash and stretch: write `Transform2D.scaleX/scaleY`.

## Particles (2D, visual)

- `emit(ParticleBurst, { x, y, preset, config?, angle? })` for bursts; `ParticleEmitter2D({ preset, rate, active, offset, layer })` for continuous emitters.
- Presets: `dust`, `sparks`, `coin`, `explosion`, `smoke`. `config` overrides `count`, `lifetime`, `speed`, `angle`, `gravity`, `drag`, `size`, `color`, `alpha`, `spread`. Seeded: the same burst looks the same.

## 3D (`@vibe-engine/3d`)

- `Mesh({ primitive: 'box' | 'sphere' | 'cylinder' | 'capsule' | 'plane', size, color, roughness, metalness, emissive, castShadows, material: 'standard' | 'unlit' | 'toon' })`.
- `Model({ asset, offset, scale, castShadows, material: '' | 'unlit' | 'toon' })`: a self-contained GLB (embedded textures).
- `Animator({ clip, speed, loop, fade })`: plays a GLB clip by name, with blending.
- `Camera3D({ follow, offset, lookOffset, fov, smoothing })`, `Light3D({ kind: 'directional' | 'ambient' | 'point', color, intensity, direction, range, shadows })`.
- `BlockGrid` (voxel/block levels, from `blockGridFromMap`), `Label3D` (like `Label2D`, offset in meters).

Prove behavior with state and events; a screenshot (`vibe screenshot`, see `testing`) only adds to that.
