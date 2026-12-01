import { PostEffect, defineScene } from '@vibe-engine/core';
import { Sprite, SpriteShader, Transform2D } from '@vibe-engine/2d';

export default defineScene({
  setup: ({ spawn }) => {
    spawn('screen', [PostEffect({ shader: 'ripple', uniforms: { amount: 2 } })]);
    spawn('hero', [Transform2D(), Sprite(), SpriteShader({ shader: 'outline', uniforms: { width: 2 } })]);
    spawn('typo', [Transform2D(), Sprite(), SpriteShader({ shader: 'glow' })]);
  },
});
