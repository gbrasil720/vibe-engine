/**
 * CONCEITUAL. Botões do menu principal.
 * - Um jogador: sobe a room 'world' num servidor local (mesmo código do dedicado).
 * - Multiplayer: conecta num servidor remoto.
 *
 * Systems são síncronos (RFC-001): `net.host`/`net.join` só pedem a conexão.
 * O resultado chega num tick seguinte como evento `NetReady` ou `NetFailed`.
 */
import { defineSystem } from '@vibe-engine/engine';
import { UiClicked, UiText, UiTextField } from '@vibe-engine/engine/ui';
import { net, NetReady, NetFailed } from '@vibe-engine/engine/net';

const PANELS = ['home-panel', 'worlds-panel', 'create-panel', 'join-panel'];

export const WorldMenu = defineSystem('menu.main', {
  stage: 'update',
  net: 'client',
  reads: [UiClicked, NetReady, NetFailed],

  update({ events, world, scene, random }) {
    const show = (id: string) => PANELS.forEach((p) => (p === id ? world.entity(p).show() : world.entity(p).hide()));
    const field = (id: string) => world.entity(id).read(UiTextField).value.trim();

    for (const { entity } of events.read(UiClicked)) {
      if (entity === 'btn-singleplayer') show('worlds-panel');
      if (entity === 'btn-multiplayer') show('join-panel');
      if (entity === 'btn-create') show('create-panel');
      if (entity === 'btn-back') show('home-panel');

      if (entity.startsWith('btn-play:')) {
        net.host({ room: 'world', local: true, params: { slot: entity.slice('btn-play:'.length) } });
      }

      if (entity === 'btn-confirm-create') {
        const typed = Number.parseInt(field('field-seed'), 10);
        const seed = Number.isFinite(typed) ? typed : random.int(0, 2 ** 31 - 1);
        const slot = `world-${random.id(8)}`;
        net.host({ room: 'world', local: true, params: { slot, create: { name: field('field-world-name') || 'novo mundo', seed } } });
      }

      if (entity === 'btn-join') {
        net.join({ url: field('field-address'), room: 'world', data: { name: field('field-player-name') } });
      }
    }

    if (events.read(NetReady).length > 0) return scene.go('world');
    // Erros explícitos: versão incompatível, sala cheia, servidor fora, nome inválido.
    for (const failed of events.read(NetFailed)) world.entity('join-error').write(UiText).text = failed.message;
  },
});
