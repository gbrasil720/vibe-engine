/**
 * Player de áudio do browser (Web Audio). Lê os eventos `audio.played` e
 * `audio.music` que a simulação emitiu desde o último frame e toca. Buses
 * `sfx`, `music` e `ui` com volume. O browser só libera som depois de um gesto:
 * `startGame` chama `unlock()` no primeiro clique ou tecla.
 */
import type { AudioBus, World } from '@vibe-engine/core';

export interface AudioPlayer {
  /** Baixa e decodifica todos os sons. Chamar antes de começar o jogo. */
  load(): Promise<void>;
  /** Libera o som (política de autoplay). Idempotente. */
  unlock(): void;
  /** Toca o que a simulação pediu desde a última chamada. */
  update(world: World): void;
  setVolume(bus: AudioBus | 'master', volume: number): void;
}

export function createAudioPlayer(opts: { assets: Record<string, string>; volumes?: Partial<Record<AudioBus | 'master', number>> }): AudioPlayer {
  const ctx = new AudioContext();
  const master = ctx.createGain();
  master.connect(ctx.destination);
  const buses = Object.fromEntries((['sfx', 'music', 'ui'] as const).map((b) => {
    const g = ctx.createGain();
    g.connect(master);
    return [b, g];
  })) as Record<AudioBus, GainNode>;
  const buffers = new Map<string, AudioBuffer>();
  let lastFrame = -1;
  let music: { track: string; source: AudioBufferSourceNode; gain: GainNode } | null = null;
  let wantedMusic: { track: string | null; volume: number; fade: number } | null = null;

  const setVolume = (bus: AudioBus | 'master', v: number) => { (bus === 'master' ? master : buses[bus]).gain.value = Math.max(0, Math.min(1, v)); };
  for (const [bus, v] of Object.entries(opts.volumes ?? {})) setVolume(bus as AudioBus, v);

  const startMusic = (want: { track: string | null; volume: number; fade: number }) => {
    if (music?.track === want.track) return;
    const now = ctx.currentTime;
    if (music) {
      const old = music;
      old.gain.gain.setValueAtTime(old.gain.gain.value, now);
      old.gain.gain.linearRampToValueAtTime(0, now + want.fade);
      old.source.stop(now + want.fade + 0.05);
      music = null;
    }
    const buffer = want.track ? buffers.get(want.track) : undefined;
    if (!want.track || !buffer) return;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(want.volume, now + Math.max(0.01, want.fade));
    source.connect(gain).connect(buses.music);
    source.start();
    music = { track: want.track, source, gain };
  };

  return {
    async load() {
      await Promise.all(Object.entries(opts.assets).map(async ([id, url]) => {
        const data = await (await fetch(url)).arrayBuffer();
        buffers.set(id, await ctx.decodeAudioData(data));
      }));
    },
    unlock() {
      if (ctx.state === 'running') return;
      void ctx.resume().then(() => { if (wantedMusic) startMusic(wantedMusic); });
    },
    update(world) {
      const from = lastFrame < 0 ? 0 : lastFrame;
      lastFrame = world.frame;
      for (const e of world.observe({ entityIds: [], sinceFrame: from }).events) {
        if (e.frame >= world.frame) continue;
        if (e.name === 'audio.music') {
          wantedMusic = e.payload as typeof wantedMusic;
          if (ctx.state === 'running') startMusic(wantedMusic!);
        } else if (e.name === 'audio.played' && ctx.state === 'running') {
          const p = e.payload as { sound: string; volume: number; pitch: number; bus: AudioBus };
          const buffer = buffers.get(p.sound);
          if (!buffer) continue;
          const source = ctx.createBufferSource();
          source.buffer = buffer;
          source.playbackRate.value = p.pitch;
          const gain = ctx.createGain();
          gain.gain.value = p.volume;
          source.connect(gain).connect(buses[p.bus]);
          source.start();
        }
      }
    },
    setVolume,
  };
}
