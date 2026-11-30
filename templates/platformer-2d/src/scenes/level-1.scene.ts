import { defineScene } from '@vibe-engine/core';
import { buildLevel, type LevelParams } from '../level/build.ts';
import map from '../maps/level-1.map.ts';
import { gameplay } from '../systems/gameplay.ts';
import { SoundEffects } from '../listeners/sound-effects.listener.ts';
import { Feedback } from '../listeners/feedback.listener.ts';
import { ProgressRecords } from '../listeners/progress.listener.ts';
import { ParticleEffects } from '../listeners/particles.listener.ts';


export default defineScene({
  systems: gameplay,
  listeners: [SoundEffects, Feedback, ProgressRecords, ParticleEffects],
  music: 'audio/music-theme',
  next: 'level-2',
  setup: (ctx) => buildLevel(ctx, map, 1, ctx.params as Partial<LevelParams> | undefined),
});
