import { defineConfig } from '@vibe-engine/core';

export default defineConfig({
  name: 'arena-3d',
  dimension: '3d',
  startScene: 'arena',
  input: './src/controls.input.ts',
  render: { width: 960, height: 540, background: '#cfe9f6' },
  physics: { gravity: [0, -20, 0] }, // mais firme que 9,81: pulo de plataforma responde melhor
  // Tema da UI: fonte e painel do Kenney UI Pack (CC0), em 9-slice (assets/ui/panel.meta.json).
  ui: {
    font: 'fonts/kenney-future',
    color: '#2a2a33',
    styles: {
      panel: { skin: 'ui/panel', padding: '2px 8px', enter: 'pop' },
      hud: { size: 16 },
      banner: { skin: 'ui/panel', padding: '6px 16px', size: 30, enter: 'pop' },
      hint: { size: 13, color: '#3a3a44' },
    },
  },
});
