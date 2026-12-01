# Multiplayer

Package: `@vibe-engine/net`. Turned on by `net` in `vibe.config.ts`: `net: { port?, url?, snapshotEvery?, maxPlayers?, lagCompensation? }`.

## Model

- The server is authoritative: it runs the same game headless (`vibe serve`; `vibe dev` starts it next to the browser and restarts it on code changes).
- Each client sends only input, predicts its own entities on the same tick, and reconciles with server snapshots (restore + re-simulate). A client that edits server-decided state locally is overwritten by the next snapshot.
- Game rules are shared code (see `project` for the client/server boundary). Read input with `inputOf(owner)`, not `input`: entities belong to player ids (`p1`, `p2`, ...). `localPlayer` in the context is this client's id (`'local'` on the server).
- Components declared with `{ net: 'local' }` (cameras, UI) are not replicated and not overwritten.
- Ids created during play must match on client and server: derive them from state (`bullet-<player>-<n>` with a counter in a component), never from `random.id()` alone.

## Rooms

`src/rooms/*.room.ts`:

```ts
import { t } from '@vibe-engine/core';
import { defineRoom } from '@vibe-engine/net';
export default defineRoom('arena', {
  scene: 'arena',
  maxPlayers: 6,
  open: 3,                 // rooms of this type always listed, even empty (default 1)
  name: 'Arena',
  rules: { killLimit: t.int({ default: 10, min: 1, max: 50 }) },   // validated; the scene reads params.rules
  profile: { name: t.string({ maxLength: 16 }) },                 // what each player sends on join
});
```

The lobby is game code and talks with events:

- Ask: `emit(NetListRooms, {})`, `emit(NetJoinRoom, { room?, type?, create?: { type, name?, rules? }, profile? })`, `emit(NetLeaveRoom, {})`.
- Answers: `NetRoomsListed { rooms, types }`, `NetJoined { room, player }`, `NetFailed { code, message }` (full room, invalid rules...), `NetConnection { status: 'reconnecting' | 'connected' | 'lost' }`.
- Server side: `NetPlayerJoined { player, profile }` (profile already cleaned and validated), `NetPlayerLeft`, `NetPlayerAway` / `NetPlayerBack` (a dropped player keeps the seat for a while). Spawn and despawn the player's entities in a listener.

## Owned entities and lag compensation

- `NetOwner({ player })` on entities a player controls: the owner predicts them; other clients draw them ~100 ms in the past, interpolated between snapshots (never jitter).
- Projectiles: `NetOwner({ player, view: 'present' })`, drawn in each viewer's present.
- Hitscan and melee: `raycast` / `overlap` with `by: playerId` (see `physics`): the server accepts what that player saw, within limits (`net.lagCompensation: { maxTicks?, tolerance? }`, `false` turns it off). Bullets swept per tick add `key: bulletId`. Slow, dodgeable projectiles go without `by`.
- Effects use `shownPosition(world, id)`.

## Testing and debugging

- Headless: `createNetServer(serverWorld)`, `createNetClient(clientWorld, link)`, `createLoopback(clock, { latencyMs, jitterMs, seed })` and `createClock()`. Open worlds with `openScene(root, { scene })` from `@vibe-engine/cli`, then advance the clock and call `server.tick()` / `client.tick()` in a loop. Assert on the server world.
- In the browser, F3 (or `?debug`) shows ping, stalls and late inputs.
- `vibe build` adds a one-file server and a Dockerfile (`dist/DEPLOY.md`).
