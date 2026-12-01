# Project: config, discovery, boundary, build, agent files

## vibe.config.ts

```ts
import { defineConfig } from '@vibe-engine/core';
export default defineConfig({
  name: 'my-game',
  dimension: '2d',                 // or '3d': picks physics and renderer
  tickRate: 60,
  startScene: 'main-menu',
  input: './src/controls.input.ts',
  render: { width: 960, height: 540, background: '#cfe9f6', scale: 'integer' },
  physics: { gravity: [0, 900] },  // false turns physics off
  audio: { volumes: { sfx: 0.8 } },
  ui: { font: 'fonts/pixel', color: '#1a1a1a', styles: {} },
  net: { port: 8787 },             // multiplayer only
});
```

Known keys: `name`, `dimension`, `tickRate`, `startScene`, `input`, `render`, `physics`, `audio`, `net`, `ui`, `agent`. Unknown keys and bad values are errors.

## Discovery

The CLI imports `src/**` in alphabetical order. `*.scene.ts`, `*.component.ts`, `*.events.ts`, `*.save.ts`, `*.resource.ts`, `*.map.ts` and `*.shader.ts` are registered automatically; systems and listeners exist only when a scene lists them; prefabs and helpers by import. The same id in two files is `duplicate-id`. `vibe info` shows what was found.

## Client / server / shared

- `client/` or `*.client.ts`: client code. `server/` or `*.server.ts`: server code. Everything else (scenes, systems, components) is shared and runs on both, headless included.
- Shared code never imports client or server files, browser packages (`@vibe-engine/web`, renderers) or `node:*`, and never touches `document`/`window`. Client and server never import each other. `import type` is free.
- `vibe check` reports `boundary-violation` with file and line.

## Browser, build and server

- No `main.ts` or `index.html` needed: `vibe dev [--port 5173]` generates the page and entry from the config and the discovered files (renderer by `dimension`, audio, UI overlay, saves in IndexedDB). Editing a file reloads the page with a fresh session (no state hot reload). An `index.html` in the project root takes over if present.
- `vibe build [--out dist]`: a static site with relative paths (any folder or static host). With `net`, also a one-file server and a Dockerfile (`dist/DEPLOY.md`).
- `vibe serve [--port] [--host]`: the authoritative multiplayer server.

## Agent files

- `AGENTS.md`: project header, the engine block between `<!-- vibe-engine:begin vX.Y.Z -->` and `<!-- vibe-engine:end -->`, and the project notes. Edit anything except the block.
- `vibe agents update` rewrites only the block for the installed engine version (run it after upgrading `@vibe-engine/*`); `vibe agents check` fails with `agents-stale` when it is out of date.
- `CLAUDE.md` contains `@AGENTS.md`; Codex and Cursor read `AGENTS.md` directly.
- These docs: `node_modules/@vibe-engine/cli/docs/`, or `vibe docs show <topic>` / `vibe docs search "<term>"`.
