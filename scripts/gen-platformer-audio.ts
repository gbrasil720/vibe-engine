/**
 * Gera os sons do template platformer-2d (WAV mono 16-bit), no estilo sfxr:
 * ondas simples + envelope, ruído com seed fixa. Determinístico: rodar de novo
 * dá os mesmos bytes. Uso: node scripts/gen-platformer-audio.ts
 */
import { mkdirSync, writeFileSync } from 'node:fs';

const RATE = 22050;
const OUT = 'templates/platformer-2d/assets/audio';

type Wave = 'square' | 'triangle' | 'saw' | 'noise';

let seed = 1;
const noise = () => ((seed = (seed * 1103515245 + 12345) >>> 0) / 0xffffffff) * 2 - 1;

/** Uma voz: frequência que vai de `from` a `to`, envelope ataque/decay linear. */
function tone(out: Float32Array, start: number, dur: number, wave: Wave, from: number, to: number, vol: number, opts: { duty?: number; attack?: number; vibrato?: number } = {}) {
  const n = Math.floor(dur * RATE);
  const s0 = Math.floor(start * RATE);
  const attack = Math.max(1, Math.floor((opts.attack ?? 0.005) * RATE));
  let phase = 0;
  let held = 0;
  for (let i = 0; i < n && s0 + i < out.length; i++) {
    const t = i / n;
    const vib = opts.vibrato ? Math.sin((i / RATE) * Math.PI * 2 * 12) * opts.vibrato : 0;
    const f = from + (to - from) * t + vib;
    phase = (phase + f / RATE) % 1;
    let v: number;
    if (wave === 'square') v = phase < (opts.duty ?? 0.5) ? 1 : -1;
    else if (wave === 'triangle') v = 4 * Math.abs(phase - 0.5) - 1;
    else if (wave === 'saw') v = 2 * phase - 1;
    else { if (i % Math.max(1, Math.floor(RATE / Math.max(f, 1))) === 0) held = noise(); v = held; }
    const env = Math.min(1, i / attack) * (1 - t);
    out[s0 + i]! += v * vol * env;
  }
}

function wav(name: string, samples: Float32Array) {
  const data = Buffer.alloc(samples.length * 2);
  samples.forEach((s, i) => data.writeInt16LE(Math.round(Math.max(-1, Math.min(1, s)) * 32767), i * 2));
  const h = Buffer.alloc(44);
  h.write('RIFF', 0); h.writeUInt32LE(36 + data.length, 4); h.write('WAVE', 8);
  h.write('fmt ', 12); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22);
  h.writeUInt32LE(RATE, 24); h.writeUInt32LE(RATE * 2, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34);
  h.write('data', 36); h.writeUInt32LE(data.length, 40);
  writeFileSync(`${OUT}/${name}.wav`, Buffer.concat([h, data]));
}

const sfx = (dur: number, draw: (o: Float32Array) => void) => { const o = new Float32Array(Math.ceil(dur * RATE)); draw(o); return o; };
const note = (n: string) => { // 'C5', 'A#4'
  const m = /^([A-G])(#?)(\d)$/.exec(n)!;
  const semis = { C: -9, D: -7, E: -5, F: -4, G: -2, A: 0, B: 2 }[m[1] as 'C'] + (m[2] ? 1 : 0) + (Number(m[3]) - 4) * 12;
  return 440 * 2 ** (semis / 12);
};

mkdirSync(OUT, { recursive: true });
wav('jump', sfx(0.18, (o) => tone(o, 0, 0.18, 'square', 260, 720, 0.35, { duty: 0.25 })));
wav('coin', sfx(0.32, (o) => { tone(o, 0, 0.07, 'square', note('B5'), note('B5'), 0.3); tone(o, 0.07, 0.25, 'square', note('E6'), note('E6'), 0.3); }));
wav('shoot', sfx(0.12, (o) => { tone(o, 0, 0.12, 'square', 1200, 180, 0.25, { duty: 0.125 }); tone(o, 0, 0.06, 'noise', 6000, 3000, 0.2); }));
wav('enemy-hit', sfx(0.1, (o) => { tone(o, 0, 0.1, 'noise', 2500, 800, 0.35); tone(o, 0, 0.08, 'square', 220, 140, 0.2); }));
wav('enemy-defeat', sfx(0.3, (o) => { tone(o, 0, 0.3, 'square', 700, 90, 0.3, { duty: 0.5 }); tone(o, 0, 0.2, 'noise', 1500, 300, 0.25); }));
wav('stomp', sfx(0.16, (o) => { tone(o, 0, 0.16, 'square', 180, 520, 0.3, { duty: 0.25 }); tone(o, 0, 0.05, 'noise', 1200, 600, 0.25); }));
wav('hurt', sfx(0.35, (o) => tone(o, 0, 0.35, 'square', 420, 120, 0.35, { duty: 0.5, vibrato: 30 })));
wav('level-complete', sfx(0.9, (o) => ['C5', 'E5', 'G5', 'C6'].forEach((n, i) => tone(o, i * 0.12, i === 3 ? 0.5 : 0.14, 'square', note(n), note(n), 0.28, { duty: 0.25 }))));
wav('game-over', sfx(1.0, (o) => ['G4', 'E4', 'C4'].forEach((n, i) => tone(o, i * 0.25, i === 2 ? 0.6 : 0.26, 'triangle', note(n), note(n) * (i === 2 ? 0.94 : 1), 0.45))));

// Música: 8 compassos a 132 bpm, baixo em triângulo + melodia em quadrada + chimbal de ruído. Loop sem emenda.
{
  const beat = 60 / 132;
  const bars = [['C3', 'C4', 'E4', 'G4'], ['A2', 'A3', 'C4', 'E4'], ['F2', 'F3', 'A3', 'C4'], ['G2', 'G3', 'B3', 'D4']];
  const lead = [
    ['E5', 'G5', 'C6', 'G5', 'E5', 'G5', 'D5', 'E5'], ['C5', 'E5', 'A5', 'E5', 'C5', 'E5', 'B4', 'C5'],
    ['A4', 'C5', 'F5', 'C5', 'A4', 'C5', 'G4', 'A4'], ['B4', 'D5', 'G5', 'D5', 'B4', 'D5', 'F5', 'D5'],
    ['E5', 'G5', 'C6', 'E6', 'D6', 'C6', 'G5', 'E5'], ['C5', 'E5', 'A5', 'C6', 'B5', 'A5', 'E5', 'C5'],
    ['F5', 'A5', 'C6', 'A5', 'G5', 'F5', 'E5', 'D5'], ['D5', 'G5', 'B5', 'D6', 'C6', 'B5', 'A5', 'G5'],
  ];
  const total = 8 * 4 * beat;
  const o = new Float32Array(Math.ceil(total * RATE));
  for (let bar = 0; bar < 8; bar++) {
    const chord = bars[bar % 4]!;
    const t0 = bar * 4 * beat;
    for (let b = 0; b < 4; b++) tone(o, t0 + b * beat, beat * 0.9, 'triangle', note(chord[0]!), note(chord[0]!), 0.32);
    lead[bar]!.forEach((n, i) => tone(o, t0 + i * beat / 2, beat / 2 * 0.85, 'square', note(n), note(n), 0.11, { duty: 0.25 }));
    for (let i = 0; i < 8; i++) tone(o, t0 + i * beat / 2, 0.03, 'noise', 9000, 9000, i % 2 ? 0.05 : 0.08);
  }
  wav('music-theme', o);
}
console.log(`ok: ${OUT}`);
