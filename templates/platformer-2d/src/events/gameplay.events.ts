import { defineEvent } from '@vibe-engine/core';

export const CoinCollected = defineEvent<{ coin: string; total: number }>('coin.collected');
export const PlayerHurt = defineEvent<{ by: string; livesLeft: number }>('player.hurt');
export const PlayerLanded = defineEvent<{ airTicks: number }>('player.landed');
export const PlayerJumped = defineEvent<{ x: number; y: number }>('player.jumped');
export const EnemyHit = defineEvent<{ enemy: string; hpLeft: number }>('enemy.hit');
export const EnemyDefeated = defineEvent<{ enemy: string; how: 'stomp' | 'shot' }>('enemy.defeated');
export const BulletImpact = defineEvent<{ x: number; y: number }>('bullet.impact');
export const ShotFired = defineEvent<{ bullet: string; dir: { x: number; y: number } }>('gun.fired');
export const LevelCompleted = defineEvent<{ level: number; coins: number }>('level.completed');
