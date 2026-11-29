/** CONCEITUAL: @studio/net ainda não existe. Não é servidor funcional. */
import { defineRoom, networkProfile } from '@studio/net';
export const ArenaRoom = defineRoom({
  id: 'arena', maxPlayers: 8,
  profile: networkProfile('realtime-authoritative', {
    tickRate: 30, snapshotRate: 15, prediction: true,
    reconciliation: true, interpolation: true,
  }),
  onJoin(ctx, player) {
    ctx.spawn('player', { ownerId: player.id, position: ctx.spawns.next() });
  },
  onInput(ctx, player, input) {
    ctx.validateAndApplyMovement(player, input);
  },
});
