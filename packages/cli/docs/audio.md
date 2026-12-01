# Audio

Sound is requested by simulation code and becomes events, so it is testable headless and part of replays. The browser plays it (Web Audio, buses `sfx`, `music`, `ui` + master).

- `audio.play(id, { volume?, pitch?, bus?, at? })` in a system or listener → event `audio.played` (`AudioPlayed`). Random variation: pass `pitch: 0.9 + random.float() * 0.2`.
- `audio.music(id | null, { volume?, fade? })` → `audio.music` (`MusicChanged`), looped with a crossfade. A scene can set `music: 'audio/theme'`.
- Ids are asset ids of kind `audio` (`assets/audio/shot.wav` → `'audio/shot'`), validated with a suggestion on typos.
- Positional: `at: entityId` (resolved to its `Transform2D` / `Transform3D` now) or `at: { x, y, z? }`. The event carries `at` as a point. 2D = stereo pan + distance; 3D = sound around the camera. An entity that no longer exists plays globally.
- Distances in `vibe.config.ts`: `audio: { volumes: { master, sfx, music, ui }, refDistance, maxDistance, rolloff }`.
- Loops attached to an entity: `AudioSource({ sound, volume, pitch, bus, playing })` plays while the entity exists and `playing` is true.

Common pattern: a listener maps game events to sounds:

```ts
export const Sfx = defineListener('audio.sfx', (on) => {
  on(PlayerJumped, (_, { audio }) => audio.play('audio/jump'));
  on(EnemyDefeated, ({ enemy }, { audio }) => audio.play('audio/hit', { at: enemy }));
});
```

Test: `game.events('audio.played')` (or `AudioPlayed`) and check `payload.sound` / `payload.at`.
