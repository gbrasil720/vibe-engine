/**
 * Player de áudio do browser (Web Audio). Lê os eventos `audio.played` e
 * `audio.music` que a simulação emitiu desde o último frame e toca. Buses
 * `sfx`, `music` e `ui` com volume. O browser só libera som depois de um gesto:
 * `startGame` chama `unlock()` no primeiro clique ou tecla.
 *
 * Posicional (#119): som com `at` e loops de `AudioSource` saem de onde estão,
 * relativos ao ouvinte que o renderer informa (centro da vista 2D: pan estéreo
 * e atenuação; câmera 3D: PannerNode HRTF). Sem ouvinte, tocam globais.
 */
import { AudioSource, createEventFeed, entityPosition, type AudioBus, type AudioPoint, type World } from '@vibe-engine/core';
import { SPATIAL_DEFAULTS, spatial2D, toWebAudio, type AudioListenerState, type SpatialOptions } from './spatial.ts';

export interface AudioPlayer {
  /** Baixa e decodifica todos os sons. Chamar antes de começar o jogo. */
  load(): Promise<void>;
  /** Libera o som (política de autoplay). Idempotente. */
  unlock(): void;
  /** Toca o que a simulação pediu desde a última chamada; `listener` posiciona o ouvinte (o que o renderer mostra). */
  update(world: World, listener?: AudioListenerState | null): void;
  setVolume(bus: AudioBus | 'master', volume: number): void;
}

export function createAudioPlayer(opts: {
  assets: Record<string, string>;
  volumes?: Partial<Record<AudioBus | 'master', number>>;
  /** Distâncias do som posicional; o que faltar vem do padrão da dimensão do ouvinte (`SPATIAL_DEFAULTS`). */
  spatial?: Partial<SpatialOptions>;
}): AudioPlayer {
  const ctx = new AudioContext();
  const master = ctx.createGain();
  master.connect(ctx.destination);
  const buses = Object.fromEntries((['sfx', 'music', 'ui'] as const).map((b) => {
    const g = ctx.createGain();
    g.connect(master);
    return [b, g];
  })) as Record<AudioBus, GainNode>;
  const buffers = new Map<string, AudioBuffer>();
  const feed = createEventFeed(); // sem repetir, e com os eventos que a rede trouxe para frames passados
  let music: { track: string; source: AudioBufferSourceNode; gain: GainNode } | null = null;
  let wantedMusic: { track: string | null; volume: number; fade: number } | null = null;
  const loops = new Map<string, { key: string; source: AudioBufferSourceNode; gain: GainNode; pan: StereoPannerNode | PannerNode | null }>();
  const spatialFor = (l: AudioListenerState): SpatialOptions => {
    const o = { ...SPATIAL_DEFAULTS[l.kind], ...opts.spatial };
    return { ...o, maxDistance: Math.max(o.maxDistance, o.refDistance) }; // só `maxDistance` no config, abaixo do ref padrão
  };

  /** Nó que posiciona (ou null = global), já ligado ao `out`. 2D: pan + ganho de distância no `gain`. */
  const positioner = (l: AudioListenerState | null | undefined, gain: GainNode, out: AudioNode): StereoPannerNode | PannerNode | null => {
    if (!l) { gain.connect(out); return null; }
    if (l.kind === '2d') { const p = ctx.createStereoPanner(); gain.connect(p).connect(out); return p; }
    const o = spatialFor(l);
    const p = new PannerNode(ctx, { panningModel: 'HRTF', distanceModel: 'inverse', refDistance: o.refDistance, maxDistance: o.maxDistance, rolloffFactor: o.rolloff });
    gain.connect(p).connect(out);
    return p;
  };
  const place = (node: StereoPannerNode | PannerNode | null, gain: GainNode, volume: number, at: AudioPoint | null, l: AudioListenerState | null | undefined) => {
    if (node instanceof StereoPannerNode && at && l?.kind === '2d') {
      const s = spatial2D(at, l, spatialFor(l));
      node.pan.value = s.pan;
      gain.gain.value = volume * s.gain;
      return;
    }
    gain.gain.value = volume;
    if (node instanceof PannerNode && at) { const p = toWebAudio(at); node.positionX.value = p.x; node.positionY.value = p.y; node.positionZ.value = p.z; }
  };
  const setListener = (l: AudioListenerState) => {
    if (l.kind !== '3d') return;
    const p = toWebAudio(l.position);
    const f = toWebAudio(l.forward);
    const L = ctx.listener;
    if (L.positionX) {
      L.positionX.value = p.x; L.positionY.value = p.y; L.positionZ.value = p.z;
      L.forwardX.value = f.x; L.forwardY.value = f.y; L.forwardZ.value = f.z;
      L.upX.value = 0; L.upY.value = 1; L.upZ.value = 0;
    } else { L.setPosition(p.x, p.y, p.z); L.setOrientation(f.x, f.y, f.z, 0, 1, 0); } // Firefox: sem AudioParam no listener
  };

  /** Loops de `AudioSource`: um por entidade enquanto ela existe e `playing`; segue a posição a cada frame. */
  const updateLoops = (world: World, l: AudioListenerState | null | undefined) => {
    const alive = new Set<string>();
    if (ctx.state === 'running') {
      for (const e of world.query(AudioSource)) {
        const a = e.read(AudioSource);
        const buffer = a.playing ? buffers.get(a.sound) : undefined;
        if (!buffer) continue;
        const at = entityPosition(world, e.id);
        const key = `${a.sound}|${a.bus}|${at && l ? l.kind : 'global'}`;
        let loop = loops.get(e.id);
        if (loop && loop.key !== key) { loop.source.stop(); loops.delete(e.id); loop = undefined; }
        if (!loop) {
          const source = ctx.createBufferSource();
          source.buffer = buffer;
          source.loop = true;
          const gain = ctx.createGain();
          source.connect(gain);
          loop = { key, source, gain, pan: positioner(at ? l : null, gain, buses[a.bus]) };
          source.start();
          loops.set(e.id, loop);
        }
        loop.source.playbackRate.value = a.pitch;
        place(loop.pan, loop.gain, a.volume, at, l);
        alive.add(e.id);
      }
    }
    for (const [id, loop] of loops) if (!alive.has(id)) { loop.source.stop(); loops.delete(id); }
  };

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
    update(world, listener) {
      if (listener) setListener(listener);
      for (const e of feed(world)) {
        if (e.name === 'audio.music') {
          wantedMusic = e.payload as typeof wantedMusic;
          if (ctx.state === 'running') startMusic(wantedMusic!);
        } else if (e.name === 'audio.played' && ctx.state === 'running') {
          const p = e.payload as { sound: string; volume: number; pitch: number; bus: AudioBus; at?: AudioPoint };
          const buffer = buffers.get(p.sound);
          if (!buffer) continue;
          const source = ctx.createBufferSource();
          source.buffer = buffer;
          source.playbackRate.value = p.pitch;
          const gain = ctx.createGain();
          source.connect(gain);
          const at = p.at ?? null;
          place(positioner(at ? listener : null, gain, buses[p.bus]), gain, p.volume, at, listener); // posição de quando começou
          source.start();
        }
      }
      updateLoops(world, listener);
    },
    setVolume,
  };
}
