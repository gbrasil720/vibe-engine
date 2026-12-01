/**
 * Áudio na simulação (RFC-001 §12, #59): tocar é emitir um evento. O headless
 * não tem som, mas os eventos ficam no log (testes, replay, `vibe run`); no
 * browser, o player de áudio do runtime web toca o que os eventos pedem.
 */
import { componentById, defineComponent } from './component.ts';
import { defineEvent } from './event.ts';
import { t } from './schema.ts';
import type { World } from './world.ts';

export type AudioBus = 'sfx' | 'music' | 'ui';
/** Ponto no mundo: px em 2D (`z` ausente), metros em 3D. */
export interface AudioPoint { x: number; y: number; z?: number }

/** `at` presente = som posicional (já resolvido para ponto: o evento se basta, no replay e na rede). */
export const AudioPlayed = defineEvent<{ sound: string; volume: number; pitch: number; bus: AudioBus; at?: AudioPoint }>('audio.played');
export const MusicChanged = defineEvent<{ track: string | null; volume: number; fade: number }>('audio.music');

export interface AudioControl {
  /** Efeito sonoro. `pitch` 1 = normal (2 = oitava acima). Variação aleatória: use `random`. */
  /**
   * `at`: id de entidade (vira a posição do Transform2D/3D dela agora) ou ponto.
   * Sem `at`, o som é global. Entidade que já não existe: toca global.
   */
  play(sound: string, opts?: { volume?: number; pitch?: number; bus?: AudioBus; at?: string | AudioPoint }): void;
  /** Troca a música (em loop) com crossfade de `fade` segundos. `null` para. */
  music(track: string | null, opts?: { volume?: number; fade?: number }): void;
}

/**
 * Loop preso a uma entidade (motor, fogueira): toca enquanto a entidade existe
 * e `playing` é true, e segue o Transform2D/3D dela no browser. O estado é este
 * componente (headless: assert em `playing`).
 */
export const AudioSource = defineComponent('AudioSource', {
  sound: t.asset('audio'),
  volume: t.number({ default: 1, min: 0, max: 1 }),
  pitch: t.number({ default: 1, min: 0.01 }),
  bus: t.enum(['sfx', 'music', 'ui'] as const, { default: 'sfx' }),
  playing: t.boolean({ default: true, doc: 'false para o loop sem tirar o componente' }),
});

/** Posição do Transform2D (px) ou Transform3D (m) da entidade, ou null (o core não depende do 2d/3d: acha pelo id). */
export function entityPosition(world: World, id: string): AudioPoint | null {
  if (!world.exists(id)) return null;
  const e = world.entity(id);
  const T2 = componentById('Transform2D');
  if (T2 && e.has(T2)) { const { x, y } = e.read(T2) as AudioPoint; return { x, y }; }
  const T3 = componentById('Transform3D');
  if (T3 && e.has(T3)) { const { x, y, z } = (e.read(T3) as { position: Required<AudioPoint> }).position; return { x, y, z }; }
  return null;
}
