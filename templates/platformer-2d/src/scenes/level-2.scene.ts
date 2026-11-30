import { defineScene } from '@vibe-engine/core';
import { buildLevel, type LevelParams } from '../level/build.ts';
import { gameplay } from '../systems/gameplay.ts';
import { SoundEffects } from '../listeners/sound-effects.listener.ts';
import { Feedback } from '../listeners/feedback.listener.ts';
import { ProgressRecords } from '../listeners/progress.listener.ts';

// prettier-ignore
const MAP = [
  '............................................................',
  '............................................................',
  '............................................................',
  '.......................................ooo..................',
  '......................................=====.................',
  '............................................................',
  '...........o.o.........ooo........................o.o.......',
  '..........=====.......=====.......===............=====......',
  '......................................................##....',
  '..P..m......e.......^....e...........o.......^....e...##.F..',
  '##############...###########...##########...################',
  '##############...###########...##########...################',
];

export default defineScene({
  systems: gameplay,
  listeners: [SoundEffects, Feedback, ProgressRecords],
  music: 'audio/music-theme',
  setup: (ctx) => buildLevel(ctx, MAP, 2, ctx.params as Partial<LevelParams> | undefined),
});
