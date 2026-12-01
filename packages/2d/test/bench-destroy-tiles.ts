/**
 * Mede o tick (ms) de um mapa grande com uma explosão por tick (#121).
 * `node packages/2d/test/bench-destroy-tiles.ts [largura] [altura]`. Sem render; só física.
 */
import { World } from '@vibe-engine/core';
import { Tilemap, Transform2D, createPhysics2D } from '@vibe-engine/2d';

const W = Number(process.argv[2] ?? 400);
const H = Number(process.argv[3] ?? 100);
const T = 16;
const tiles: number[] = [];
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) tiles.push(y > H / 2 + Math.round(Math.sin(x / 7) * 4) || (y % 9 === 0 && x % 13 < 6) ? 1 : -1);
const world = new World({ seed: 1 });
world.setPhysics(await createPhysics2D());
world.spawn('map', [Transform2D({ x: 0, y: 0 }), Tilemap({ tileset: '', tileWidth: T, tileHeight: T, width: W, height: H, layers: [{ name: 'ground', tiles, collides: true, z: 0 }], version: 0 })]);
world.step(1);

const time = (n: number, each: (i: number) => void) => {
  const ms: number[] = [];
  for (let i = 0; i < n; i++) {
    each(i);
    const t0 = performance.now();
    world.step(1);
    ms.push(performance.now() - t0);
  }
  ms.sort((a, b) => a - b);
  return { median: ms[n >> 1]!, p95: ms[Math.floor(n * 0.95)]! };
};
const idle = time(60, () => {});
const boom = time(60, (i) => {
  const tm = world.entity('map').write(Tilemap);
  // Buraco de raio 3 tiles num ponto diferente a cada tick (a mesma mudança que destroyTiles faz).
  const cx = (i * 37) % W, cy = Math.floor(H / 2) + (i % 5);
  for (let y = cy - 3; y <= cy + 3; y++) for (let x = cx - 3; x <= cx + 3; x++) {
    if (x < 0 || y < 0 || x >= W || y >= H || (x - cx) ** 2 + (y - cy) ** 2 > 9) continue;
    tm.layers[0]!.tiles[y * W + x] = -1;
  }
  tm.version++;
});
const f = (n: number) => n.toFixed(2);
console.log(`${W}×${H} tiles: tick sem explosão ${f(idle.median)} ms (p95 ${f(idle.p95)}); com uma explosão por tick ${f(boom.median)} ms (p95 ${f(boom.p95)})`);
