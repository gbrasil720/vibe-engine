import { defineScene } from '@vibe-engine/core';
import { Icon } from './icon.component.ts';

export default defineScene({
  setup: ({ spawn }) => spawn('sign', [Icon({ image: 'sprites/sign' })]), // linha 5: não existe assets/sprites/sign.png
});
