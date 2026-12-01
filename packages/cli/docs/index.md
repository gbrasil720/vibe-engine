# vibe-engine docs

Reference for the engine version installed in this project. It ships inside `@vibe-engine/cli`, so it always matches the code in `node_modules`. Read a topic with `vibe docs show <topic>`; search every topic with `vibe docs search "<term>"`.

The engine is TypeScript, code-first and headless-first: the game is a set of files discovered by suffix, every rule runs without a screen, and the same seed and inputs always give the same state.

| Topic | Covers |
|---|---|
| `ecs` | entities, components (`t.*`), systems, stages, the system context, events, listeners, resources, hard rules |
| `scenes` | scenes, prefabs, states, text maps (`defineMap`) |
| `input` | `defineInput`, action types, keyboard/mouse/pointer bindings, input in tests |
| `physics` | 2D and 3D bodies, colliders, contact events, `raycast`/`overlap`, destructible tilemaps |
| `graphics` | sprites, sprite sheets, tilemaps, cameras, particles, juice, 3D meshes/models/lights, labels |
| `shaders` | `defineShader`, `SpriteShader`, `PostEffect`, `MeshShader`, presets, materials |
| `audio` | `audio.play`, music, buses, positional sound, `AudioSource` |
| `ui` | UI entities, focus and clicks, text fields, `bindText`, theme and 9-slice skins |
| `saves` | `defineSave`, slots, migrations, stores |
| `assets` | asset ids, catalog, `.meta.json`, validation |
| `multiplayer` | server authority, rooms, profiles, `NetOwner`, lag compensation, `vibe serve` |
| `testing` | `gameTest`, `vibe test`, runs, replay, sessions, screenshots |
| `project` | `vibe.config.ts`, file discovery, client/server boundary, `vibe dev`/`build`/`serve`, agent files |

When a name here disagrees with your memory, trust this file and the `.d.ts` files in `node_modules/@vibe-engine/*`.
