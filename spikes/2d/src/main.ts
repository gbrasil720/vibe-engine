// Browser: mesma simulação de sim.ts, render com PixiJS.
// ?script → roda o roteiro fixo, para no frame 600 e expõe o hash em window.__spike.
import { Application, Graphics } from 'pixi.js';
import { createSim, scriptedInput, hashSnapshot, TICK_RATE, type Input } from './sim.ts';

const scripted = new URLSearchParams(location.search).has('script');
const sim = await createSim();
const app = new Application();
await app.init({ width: 960, height: 320, background: '#f4f4f2', antialias: true });
document.body.appendChild(app.canvas);

const S = sim.PX;
const world = new Graphics()
  .rect(0, 8.5 * S, 30 * S, 1 * S).fill('#1a1a1a')
  .rect(7.5 * S, 5.75 * S, 3 * S, 0.5 * S).fill('#1a1a1a');
const coins = new Graphics();
const player = new Graphics().rect(-0.4 * S, -0.6 * S, 0.8 * S, 1.2 * S).fill('#5a5a5a');
app.stage.addChild(world, coins, player);

const keys = new Set<string>();
addEventListener('keydown', (e) => keys.add(e.code));
addEventListener('keyup', (e) => keys.delete(e.code));
const keyboardInput = (): Input => ({
  move: keys.has('ArrowRight') ? 1 : keys.has('ArrowLeft') ? -1 : 0,
  jump: keys.has('Space') || keys.has('ArrowUp'),
});

const hud = document.getElementById('hud')!;
const DT = 1000 / TICK_RATE;
let acc = 0;
let frame = 0;
const STOP = 600;

app.ticker.add((t) => {
  acc += t.deltaMS;
  while (acc >= DT && !(scripted && frame >= STOP)) {
    sim.step(scripted ? scriptedInput(frame) : keyboardInput());
    frame++;
    acc -= DT;
  }
  const snap = sim.snapshot();
  player.position.set(snap.player.x * S, snap.player.y * S);
  coins.clear();
  for (const c of sim.coinPositions()) coins.circle(c.x * S, c.y * S, 0.3 * S).fill('#9a9a9a');
  hud.textContent = `frame ${snap.frame}  score ${snap.score}  grounded ${snap.player.grounded}`;
  if (scripted && frame >= STOP && !(window as any).__spike) {
    (window as any).__spike = { hash: hashSnapshot(snap), snapshot: snap };
    hud.textContent += `\nhash ${hashSnapshot(snap)}`;
  }
});
