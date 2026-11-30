import { defineEvent } from '@vibe-engine/core';

export const FighterJumped = defineEvent<{ fighter: string }>('fighter.jumped');
export const FighterLanded = defineEvent<{ fighter: string; airTicks: number }>('fighter.landed');
export const ShotFired = defineEvent<{ gun: string; bullet: string; dir: { x: number; y: number } }>('gun.fired');
export const FighterHit = defineEvent<{ fighter: string; by: string; hpLeft: number }>('fighter.hit');
export const FighterKilled = defineEvent<{ fighter: string; by: string; x: number; y: number }>('fighter.killed');
export const FighterRespawned = defineEvent<{ fighter: string }>('fighter.respawned');
export const MatchOver = defineEvent<{ winner: string }>('match.over');
export const BulletImpact = defineEvent<{ x: number; y: number }>('bullet.impact');
