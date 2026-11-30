import { defineScene } from '@vibe-engine/core';
import { Count } from '../count.system.ts';
import { Counter } from '../counter.component.ts';

export default defineScene({ systems: [Count], next: 'crashing', setup: ({ spawn }) => spawn('counter', [Counter()]) });
