/**
 * CONCEITUAL. Outro listener para o mesmo evento: o system de contatos não
 * sabe que existe som nem partícula. Adicionar efeito = criar arquivo novo,
 * sem tocar na regra do jogo.
 */
import { defineListener } from '@vibe-engine/engine';
import { Particles2D, Transform2D } from '@vibe-engine/engine/2d';
import { CoinCollected } from '../events/gameplay.events.ts';

export const CoinBurst = defineListener('fx.coin-burst', (on) => {
  on(CoinCollected, ({ coin }, { world }) => {
    // Listeners rodam antes do despawn ser aplicado (fim do stage), então a moeda ainda existe aqui.
    const at = world.entity(coin).read(Transform2D);
    world.spawn(`burst:${coin}`, [
      Transform2D({ x: at.x, y: at.y }),
      Particles2D({ preset: 'sparkle', count: 8, lifetimeSeconds: 0.4, despawnWhenDone: true }),
    ]);
  });
});
