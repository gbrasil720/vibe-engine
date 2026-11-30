/**
 * Áudio na simulação (RFC-001 §12, #59): tocar é emitir um evento. O headless
 * não tem som, mas os eventos ficam no log (testes, replay, `vibe run`); no
 * browser, o player de áudio do runtime web toca o que os eventos pedem.
 */
import { defineEvent } from './event.ts';

export type AudioBus = 'sfx' | 'music' | 'ui';

export const AudioPlayed = defineEvent<{ sound: string; volume: number; pitch: number; bus: AudioBus }>('audio.played');
export const MusicChanged = defineEvent<{ track: string | null; volume: number; fade: number }>('audio.music');

export interface AudioControl {
  /** Efeito sonoro. `pitch` 1 = normal (2 = oitava acima). Variação aleatória: use `random`. */
  play(sound: string, opts?: { volume?: number; pitch?: number; bus?: AudioBus }): void;
  /** Troca a música (em loop) com crossfade de `fade` segundos. `null` para. */
  music(track: string | null, opts?: { volume?: number; fade?: number }): void;
}
