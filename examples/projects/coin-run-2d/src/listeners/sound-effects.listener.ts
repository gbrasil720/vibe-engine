/**
 * CONCEITUAL. Listener = reage a eventos. Use quando a pergunta é
 * "quando X acontecer, faça Y" (som, partícula, conquista, analytics).
 * Use system quando a pergunta é "a cada tick, atualize Z" (movimento, IA).
 *
 * Listeners rodam dentro do tick, no fim do stage em que o evento foi
 * emitido, sempre na mesma ordem. Não são callbacks soltos: aparecem no
 * trace (`events_since` mostra quem ouviu cada evento) e no replay.
 */
import { defineListener } from '@vibe-engine/engine';
import { playSound } from '@vibe-engine/engine/audio';
import { CoinCollected, PlayerHurt, PlayerJumped } from '../events/gameplay.events.ts';

export const SoundEffects = defineListener('audio.sfx', (on) => {
  on(CoinCollected, () => playSound('audio/coin'));
  on(PlayerHurt, () => playSound('audio/hurt'));
  on(PlayerJumped, ({ fromGround }) => playSound('audio/jump', { pitch: fromGround ? 1 : 1.15 }));
});
