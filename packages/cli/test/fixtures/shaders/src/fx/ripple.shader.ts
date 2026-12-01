import { defineShader, t } from '@vibe-engine/core';

export default defineShader('ripple', {
  uniforms: { amount: t.number(), tint: t.color({ default: '#1a1a1a' }) },
  fragment: `
void main() {
  vec2 uv = vUv + vec2(sin(vArea.y * 40.0 + time * 6.0) * amount * uTexel.x, 0.0);
  finalColor = texture(uTexture, uv);
}`,
});
