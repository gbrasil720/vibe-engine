/**
 * CONCEITUAL. Eventos tipados do gameplay. Aparecem em `events_since` (MCP),
 * no painel de eventos do preview e no trace de replay.
 */
import { defineEvent } from '@vibe-engine/engine';

export const CoinCollected = defineEvent<{ coin: string; value: number; score: number }>('coin.collected');
export const PlayerHurt = defineEvent<{ by: string; livesLeft: number }>('player.hurt');
export const PlayerJumped = defineEvent<{ fromGround: boolean }>('player.jumped');
export const LevelFinished = defineEvent<{ status: 'won' | 'lost'; score: number }>('level.finished');
