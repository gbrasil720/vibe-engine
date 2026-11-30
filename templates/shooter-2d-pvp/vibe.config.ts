import { defineConfig } from '@vibe-engine/core';

export default defineConfig({
  name: 'shooter-2d-pvp',
  dimension: '2d',
  startScene: 'lobby', // no browser; o servidor roda as salas (src/rooms/*.room.ts)
  input: './src/controls.input.ts',
  render: { width: 960, height: 540, background: '#cfe9f6', scale: 'integer' },
  physics: { gravity: [0, 900] },
  audio: { volumes: { music: 0.35, sfx: 0.8 } },
  // Tema da UI: skins 9-slice em pixel art (assets/ui/*.png + .meta.json com "slice") e estilos nomeados.
  // Botões e textos usam `button` e `text` sozinhos; o resto entra com UiStyle({ use: 'panel' }).
  ui: {
    font: 'ui-monospace, SFMono-Regular, Menlo, monospace',
    color: '#1a1a1a',
    styles: {
      button: {
        skin: 'ui/button', skinScale: 3, size: 14, weight: 'bold', uppercase: true, letterSpacing: 1, padding: '0 10px 2px', minWidth: 240, transition: 60,
        hover: { skin: 'ui/button-hover' },
        focused: { skin: 'ui/button-focus', color: '#f4f4f2' },
        pressed: { skin: 'ui/button-pressed', padding: '4px 10px 0' },
        disabled: { opacity: 0.45 },
      },
      panel: { skin: 'ui/panel', skinScale: 3, padding: '6px 10px', enter: 'pop' },
      title: { textAlign: 'center', size: 30, weight: 'bold', uppercase: true, letterSpacing: 3 },
      muted: { textAlign: 'center', size: 12, color: '#5a5a5a', letterSpacing: 1 },
      hud: { size: 14, weight: 'bold' },
      banner: { skin: 'ui/panel', skinScale: 3, padding: '8px 18px', size: 28, weight: 'bold', uppercase: true, letterSpacing: 2, enter: 'pop' },
    },
  },
  // Multiplayer: `vibe dev` sobe o servidor autoritativo junto; cada aba do browser é um jogador.
  net: { port: 8787 },
});
