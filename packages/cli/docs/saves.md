# Saves

Persistent data (progress, settings, records) in `src/**/*.save.ts`, discovered automatically:

```ts
import { defineSave, t } from '@vibe-engine/core';
export const Progress = defineSave('progress', {
  version: 2,
  schema: { bestCoins: t.int(), wins: t.int() },
  migrations: { 2: (v1) => ({ ...v1, wins: 0 }) },
});
```

- Ids and slots are kebab-case. Every version above 1 needs a migration (`{ 2: (v1) => v2 }`); bump `version` whenever the schema changes and never rename the save id.
- API (`saves` in systems, listeners and scene `setup`; `world.saves` outside): `load(Save, slot = 'default')`, `save(Save, slot, value)`, `update(Save, slot, (v) => { ... })`, `exists`, `reset`, `list`.
- Calls are synchronous (cached); writing to the store happens after the tick and emits `save.written` (`SaveWritten`).
- Loading applies migrations and validates. Bad JSON, a future version or a wrong schema loads defaults and emits `save.corrupted` (`SaveCorrupted`) instead of throwing.
- Stores: `memorySaveStore()` (default in tests and headless), `fileSaveStore(dir)` (`vibe run --save-dir <dir>`), `indexedDbSaveStore(name)` (browser; `vibe dev` and `vibe build` use it).
- Tests: `game.start({ scene, seed, saves: memorySaveStore() })` to start with a known store.
