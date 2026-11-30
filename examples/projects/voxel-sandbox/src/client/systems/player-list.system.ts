/** CONCEITUAL. Só cliente: lista de quem está online, com ping. */
import { defineSystem } from '@vibe-engine/engine';
import { UiText } from '@vibe-engine/engine/ui';

export const PlayerList = defineSystem({
  id: 'client.player-list',
  stage: 'update',
  net: 'client',
  update({ world, net }) {
    const list = world.entity('player-list');
    if (!list.visible) return;
    list.child('player-list-text').write(UiText).text =
      net.players.map((p) => `${p.data.name.padEnd(16)} ${p.pingMs} ms`).join('\n');
  },
});
