# Assets

Files under `assets/`. The **id** is the path under `assets/` without extension: `assets/sprites/coin.png` → `'sprites/coin'`.

| Kind | Extensions |
|---|---|
| `image` | `.png`, `.jpg`, `.webp` |
| `model` | `.glb` (self-contained: textures embedded), `.gltf` |
| `audio` | `.wav`, `.ogg`, `.mp3` |
| `font` | `.woff2`, `.ttf` |
| `data` | `.json`, `.csv` |
| `tilemap` | `.tmj`, `.ldtk` |

- Component fields typed `t.asset(kind)` (`Sprite.asset`, `Model.asset`, `AudioSource.sound`, ...) are checked against the catalog: a missing id or wrong kind fails at `spawn` (with file and line), on `add` and on a system write, with a suggestion (`did you mean 'sprites/coin'?`). This also happens headless, so a typo breaks `vibe run` and tests, not only the browser.
- `.meta.json` next to an image: sprite sheet (`frame`, `animations`, see `graphics`) or 9-slice (`slice`, see `ui`). The CLI validates it against the image size.
- `vibe assets [--kind image]` lists the catalog (id, kind, size, hash, image size, frames, animations).
- `vibe check` reports `asset-invalid` (bad signature or JSON), `asset-missing` and `duplicate-id` (same id with two extensions), each with the file.
- The browser bundles assets through `vibe dev` / `vibe build`; there is no per-scene preload yet (all images load at start).
