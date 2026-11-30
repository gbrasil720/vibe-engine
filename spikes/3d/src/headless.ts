// Node, sem DOM: roda N ticks com input roteirizado e imprime estado + hash.
import { createSim, scriptedInput, hashSnapshot } from './sim.ts';

const FRAMES = Number(process.argv[2] ?? 600);
const RUNS = Number(process.argv[3] ?? 3);

const hashes: string[] = [];
let last;
for (let r = 0; r < RUNS; r++) {
  const sim = await createSim();
  const t0 = performance.now();
  for (let f = 0; f < FRAMES; f++) sim.step(scriptedInput(f));
  const ms = performance.now() - t0;
  last = sim.snapshot();
  hashes.push(hashSnapshot(last));
  console.log(`run ${r + 1}: ${FRAMES} ticks em ${ms.toFixed(1)} ms (${(ms / FRAMES * 1000).toFixed(1)} µs/tick) hash=${hashes.at(-1)}`);
}
console.log('snapshot final:', JSON.stringify(last));
console.log('typeof window:', typeof (globalThis as { window?: unknown }).window);
console.log(new Set(hashes).size === 1 ? 'DETERMINISTIC: hashes iguais' : 'DIVERGENT: hashes diferentes');

// EXPECT_HASH: hash medido em outra plataforma (ex.: macOS ARM). Falha se divergir.
const expected = process.env.EXPECT_HASH;
if (new Set(hashes).size !== 1) process.exit(1);
if (expected && hashes[0] !== expected) {
  console.error(`CROSS-PLATFORM MISMATCH: esperado ${expected}, obtido ${hashes[0]} (${process.platform}/${process.arch})`);
  process.exit(1);
}
if (expected) console.log(`CROSS-PLATFORM OK: ${process.platform}/${process.arch} = ${expected}`);
