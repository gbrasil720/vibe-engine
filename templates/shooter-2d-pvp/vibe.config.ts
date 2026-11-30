import { defineConfig } from '@vibe-engine/core';

export default defineConfig({
  name: 'shooter-2d-pvp',
  dimension: '2d',
  startScene: 'lobby', // no browser; o servidor roda as salas (src/rooms/*.room.ts)
  input: './src/controls.input.ts',
  render: { width: 960, height: 540, background: '#cfe9f6', scale: 'integer' },
  physics: { gravity: [0, 900] },
  audio: { volumes: { music: 0.35, sfx: 0.8 } },
  // Multiplayer: `vibe dev` sobe o servidor autoritativo junto; cada aba do browser é um jogador.
  net: { port: 8787 },
});
