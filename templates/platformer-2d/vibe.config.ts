import { defineConfig } from '@vibe-engine/core';

export default defineConfig({
  name: 'platformer-2d',
  dimension: '2d',
  startScene: 'level-1',
  input: './src/controls.input.ts',
  render: { width: 960, height: 540, background: '#cfe9f6', scale: 'integer' },
  physics: { gravity: [0, 900] },
});
