import { UiImage, UiText, defineSystem } from '@vibe-engine/core';
import { Player } from '../components/player.component.ts';
import { Level } from '../components/level.component.ts';

const BANNER = { playing: '', completed: 'fase concluída', won: 'você venceu!', 'game-over': 'game over' };

/** Escreve o estado do jogo na UI (o texto exibido é estado: testes conferem sem tela). */
export const Hud = defineSystem('ui.hud', {
  stage: 'update',
  update({ world }) {
    if (!world.exists('player') || !world.exists('level') || !world.exists('hud')) return;
    const p = world.entity('player').read(Player);
    const level = world.entity('level').read(Level);
    const set = (id: string, text: string) => { if (world.entity(id).read(UiText).text !== text) world.entity(id).write(UiText).text = text; };
    for (let i = 1; i <= 3; i++) {
      const asset = i <= p.lives ? 'sprites/heart' : 'sprites/heart-empty';
      if (world.entity(`hud/heart-${i}`).read(UiImage).asset !== asset) world.entity(`hud/heart-${i}`).write(UiImage).asset = asset;
    }
    set('hud/coins', `moedas ${p.coins}`);
    set('hud/level', `fase ${level.number}`);
    set('banner', BANNER[level.status]);
  },
});
