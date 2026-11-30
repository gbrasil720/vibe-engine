import { defineConfig } from '@vibe-engine/core';

export default defineConfig({
  name: 'fixture',
  dimension: '2d',
  startScene: 'counting',
  input: './src/controls.input.ts',
  physics: false,
});
