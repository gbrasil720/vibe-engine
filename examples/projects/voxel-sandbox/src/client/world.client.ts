/**
 * CONCEITUAL. Entrada do cliente (vibe.config.ts > multiplayer.client).
 * Tudo aqui é visual ou local: câmera, malhas, UI, menus. Nada decide estado
 * oficial; escrever em campo `net: 'server'` é erro em dev.
 */
import { defineClient } from '@vibe-engine/engine/net';
import { Transform3D, Camera3D } from '@vibe-engine/engine/3d';
import { FirstPersonCamera } from './systems/first-person-camera.system.ts';
import { ChunkStreaming } from './systems/chunk-streaming.system.ts';
import { InGameMenu } from './systems/in-game-menu.system.ts';
import { PlayerList } from './systems/player-list.system.ts';
import { crosshair } from './ui/crosshair.ui.ts';
import { hotbar } from './ui/hotbar.ui.ts';
import { debugOverlay } from './ui/debug-overlay.ui.ts';
import { pauseOverlay } from './ui/pause-overlay.ui.ts';
import { playerList } from './ui/player-list.ui.ts';

export default defineClient({
  scene: 'world',
  systems: [FirstPersonCamera, ChunkStreaming, InGameMenu, PlayerList],

  // Roda quando o cliente entra e recebe o próprio jogador.
  onReady({ spawn, local }) {
    local.entity.spawnChild('camera', [Transform3D({ position: { x: 0, y: 1.62, z: 0 } }), Camera3D({ fov: 75, near: 0.05, far: 160 })]);
    spawn('crosshair', crosshair());
    spawn('hotbar', hotbar());
    spawn('player-list', playerList(), { hidden: true });
    spawn('debug-overlay', debugOverlay(), { hidden: true });
    spawn('pause-overlay', pauseOverlay(), { hidden: true });
  },
});
