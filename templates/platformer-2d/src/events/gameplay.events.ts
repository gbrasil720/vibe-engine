import { defineEvent } from '@vibe-engine/core';

export const CoinCollected = defineEvent<{ coin: string; total: number }>('coin.collected');
export const PlayerHurt = defineEvent<{ by: string; livesLeft: number }>('player.hurt');
export const PlayerJumped = defineEvent<{ x: number; y: number }>('player.jumped');
export const EnemyStomped = defineEvent<{ enemy: string }>('enemy.stomped');
export const LevelCompleted = defineEvent<{ level: number; coins: number }>('level.completed');
