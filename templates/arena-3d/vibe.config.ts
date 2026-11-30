import { defineConfig } from '@vibe-engine/core';

export default defineConfig({
  name: 'arena-3d',
  dimension: '3d',
  startScene: 'arena',
  input: './src/controls.input.ts',
  render: { width: 960, height: 540, background: '#cfe9f6' },
  physics: { gravity: [0, -20, 0] }, // mais firme que 9,81: pulo de plataforma responde melhor
});
