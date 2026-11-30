/** CONCEITUAL. */
import { defineEvent } from '@vibe-engine/engine';

export const BlockBroken = defineEvent<{ at: [number, number, number]; block: number; by: string }>('block.broken');
export const BlockPlaced = defineEvent<{ at: [number, number, number]; block: number; by: string }>('block.placed');
export const PlayerJoined = defineEvent<{ player: string; name: string }>('player.joined');
export const PlayerLeft = defineEvent<{ player: string }>('player.left');
