import { defineConfig } from '@vibe-engine/core';

export default defineConfig({
  dimension: '2d',
  physics: false,
  ui: {
    font: 'fonts/pixel',
    styles: {
      button: { skin: 'ui/button', skinScale: 3 },
      panel: { skin: 'ui/panel' }, // imagem sem slice
      title: { font: 'fonts/missing' }, // fonte que não existe
      body: { font: 'Georgia, serif' }, // família CSS: ok
    },
  },
});
