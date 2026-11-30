import { defineConfig } from '@vibe-engine/core';

export default defineConfig({
  name: 'platformer-2d',
  dimension: '2d',
  startScene: 'level-1',
  input: './src/controls.input.ts',
  render: { width: 960, height: 320, background: '#f4f4f2' },
  physics: { gravity: [0, 980] },
});
