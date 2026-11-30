/**
 * CONCEITUAL. Menu principal: um jogador (mundos locais), multiplayer
 * (entrar num servidor) e opções. Só cliente.
 */
import { defineScene } from '@vibe-engine/engine';
import { UiAnchor, UiStack, UiText, UiButton, UiTextField, UiFocus } from '@vibe-engine/engine/ui';
import { net } from '@vibe-engine/engine/net';
import { WorldMenu } from '../systems/world-menu.system.ts';

export default defineScene({
  systems: [WorldMenu],

  async setup({ spawn }) {
    // Pergunta ao servidor local (no próprio browser) quais mundos existem.
    const worlds = await net.local.listing('world', 'worlds');

    spawn('title', [UiAnchor({ corner: 'top-center', margin: 40 }), UiText({ text: 'voxel sandbox', size: 24, font: 'mono' })]);

    spawn('home-panel', [UiAnchor({ corner: 'center' }), UiStack({ direction: 'column', gap: 6 }), UiFocus({ trap: true })], (panel) => {
      panel.spawn('btn-singleplayer', [UiButton({ label: 'um jogador' })]);
      panel.spawn('btn-multiplayer', [UiButton({ label: 'multiplayer' })]);
    });

    spawn('worlds-panel', [UiAnchor({ corner: 'center' }), UiStack({ direction: 'column', gap: 6 }), UiFocus({ trap: true })], (panel) => {
      for (const w of worlds) panel.spawn(`btn-play:${w.slot}`, [UiButton({ label: `${w.name} · ${w.minutes} min` })]);
      if (worlds.length === 0) panel.spawn('no-worlds', [UiText({ text: 'nenhum mundo ainda', size: 10 })]);
      panel.spawn('btn-create', [UiButton({ label: 'criar mundo' })]);
      panel.spawn('btn-back', [UiButton({ label: 'voltar' })]);
    }, { hidden: true });

    spawn('create-panel', [UiAnchor({ corner: 'center' }), UiStack({ direction: 'column', gap: 6 }), UiFocus({ trap: true })], (panel) => {
      panel.spawn('field-world-name', [UiTextField({ label: 'nome do mundo', value: 'novo mundo', maxLength: 32 })]);
      panel.spawn('field-seed', [UiTextField({ label: 'seed (vazio = aleatório)', value: '', inputMode: 'numeric' })]);
      panel.spawn('btn-confirm-create', [UiButton({ label: 'criar' })]);
      panel.spawn('btn-back', [UiButton({ label: 'voltar' })]);
    }, { hidden: true });

    spawn('join-panel', [UiAnchor({ corner: 'center' }), UiStack({ direction: 'column', gap: 6 }), UiFocus({ trap: true })], (panel) => {
      panel.spawn('field-address', [UiTextField({ label: 'endereço', value: 'wss://', maxLength: 200 })]);
      panel.spawn('field-player-name', [UiTextField({ label: 'seu nome', value: 'player', maxLength: 16 })]);
      panel.spawn('btn-join', [UiButton({ label: 'entrar' })]);
      panel.spawn('join-error', [UiText({ text: '', size: 10 })]);
      panel.spawn('btn-back', [UiButton({ label: 'voltar' })]);
    }, { hidden: true });
  },
});
