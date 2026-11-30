/**
 * CONCEITUAL. Uma cena é um módulo TS: quais systems rodam e o que nasce.
 *
 * - O nome do arquivo sem `.scene.ts` é o id da cena (`level-1`), usado por `vibe run --scene`,
 *   pelos testes e pelo MCP.
 * - O primeiro argumento de `spawn` é o id estável da entidade. Ele aparece em
 *   logs, eventos, inspector e replay. Ids duplicados são erro com arquivo e linha.
 * - Geometria grande (chão, plataformas) vem do tilemap exportado do Tiled/LDtk;
 *   o código cuida do que tem comportamento.
 */
import { defineScene } from '@vibe-engine/engine';
import { Camera2D, Tilemap } from '@vibe-engine/engine/2d';
import { GameState } from '../components/game-state.component.ts';
import { player } from '../prefabs/player.prefab.ts';
import { coin } from '../prefabs/coin.prefab.ts';
import { slime } from '../prefabs/slime.prefab.ts';
import { goalFlag } from '../prefabs/goal-flag.prefab.ts';
import { hud } from '../ui/hud.ui.ts';
import { endBanner } from '../ui/end-banner.ui.ts';
import { PlayerController } from '../systems/player-controller.system.ts';
import { PatrolSystem } from '../systems/patrol.system.ts';
import { PickupsAndDamage } from '../systems/contacts.system.ts';
import { LevelRules } from '../systems/level-rules.system.ts';
import { Autosave } from '../systems/autosave.system.ts';
import { PauseMenu } from '../systems/pause-menu.system.ts';
import { pauseOverlay } from '../ui/pause-overlay.ui.ts';
import { SoundEffects } from '../listeners/sound-effects.listener.ts';
import { CoinBurst } from '../listeners/coin-burst.listener.ts';

const COINS: Array<[number, number]> = [
  [120, 200], [140, 200], [160, 200],
  [300, 140], [320, 120], [340, 140],
  [520, 180], [700, 100],
];

export default defineScene({
  next: 'level-1', // um só nível no exemplo; num jogo real: 'level-2'
  // Ordem dentro de cada stage = ordem desta lista (ou `after:` no system).
  systems: [PlayerController, PatrolSystem, PickupsAndDamage, LevelRules, Autosave, PauseMenu],
  listeners: [SoundEffects, CoinBurst],

  setup({ spawn }) {
    spawn('level', [Tilemap({ asset: 'tilemaps/level-1', collisionLayer: 'solid' })]);

    spawn('player', player({ x: 32, y: 220 }));
    COINS.forEach(([x, y], i) => spawn(`coin-${i + 1}`, coin({ x, y })));
    spawn('slime-1', slime({ fromX: 260, toX: 360, y: 232 }));
    spawn('slime-2', slime({ fromX: 600, toX: 680, y: 232 }));
    spawn('goal', goalFlag({ x: 920, y: 232 }));

    spawn('game', [GameState({ lives: 3, coinsTotal: COINS.length })]);
    spawn('camera', [Camera2D({ follow: 'player', deadzone: [40, 30], bounds: [0, 0, 960, 270] })]);
    spawn('hud', hud());
    spawn('end-banner', endBanner());
    spawn('pause-overlay', pauseOverlay(), { hidden: true });
  },
});
