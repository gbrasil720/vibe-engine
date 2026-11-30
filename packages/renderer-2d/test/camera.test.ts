import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Camera2D } from '@vibe-engine/2d';
import { cameraStart, cameraStep } from '../src/camera.ts';

// Regressão do "player tremendo": com frames irregulares (0, 1 ou 2 ticks por frame, alpha
// qualquer), a posição do alvo na tela (alvo − câmera, ambos interpolados) não pode ter ruído.
test('the followed target keeps a smooth screen position with irregular frames', () => {
  const c = { ...Camera2D().value, zoom: 3, deadzone: { x: 12, y: 24 }, smoothing: 0.12, lookahead: { x: 28, y: 0 } };
  const view = { width: 960, height: 540 };
  const dt = 1 / 60;
  const v = 120;
  let tick = 0;
  let pPrev = 0;
  let pCurr = 0;
  let camPrev = cameraStart(c, { x: 0, y: 0 }, view);
  let camCurr = camPrev;
  let seed = 7;
  const rnd = () => ((seed = (seed * 1103515245 + 12345) >>> 0) / 0xffffffff);
  const screen: number[] = [];
  let acc = 0;
  for (let frame = 0; frame < 900; frame++) {
    acc += 1 / 60 + (rnd() - 0.5) * 0.006; // ±3 ms de variação por frame
    while (acc >= dt) {
      acc -= dt;
      tick++;
      pPrev = pCurr;
      pCurr = tick * v * dt;
      camPrev = camCurr;
      camCurr = cameraStep(c, camCurr, { x: pCurr, y: 0 }, { x: v, y: 0 }, dt, view);
    }
    const a = acc / dt;
    const p = pPrev + (pCurr - pPrev) * a;
    const cam = camPrev.x + (camCurr.x - camPrev.x) * a;
    screen.push((p - cam) * c.zoom);
  }
  const steady = screen.slice(300); // depois da câmera assentar (lookahead + smoothing)
  const spread = Math.max(...steady) - Math.min(...steady);
  assert.ok(spread < 0.05, `target wobbles ${spread.toFixed(3)} screen px (should be ~0)`);
});

test('deadzone: the camera does not move while the target stays inside it; bounds clamp', () => {
  const c = { ...Camera2D().value, zoom: 1, deadzone: { x: 20, y: 20 }, bounds: { x: 0, y: 0, width: 1000, height: 500 } };
  const view = { width: 200, height: 100 };
  let s = cameraStart(c, { x: 500, y: 250 }, view);
  for (let i = 0; i < 10; i++) s = cameraStep(c, s, { x: 515, y: 250 }, { x: 0, y: 0 }, 1 / 60, view);
  assert.equal(s.x, 500, 'inside the deadzone');
  s = cameraStep(c, s, { x: 560, y: 250 }, { x: 0, y: 0 }, 1 / 60, view);
  assert.equal(s.x, 540, 'follows the edge of the deadzone');
  s = cameraStart(c, { x: 10, y: 10 }, view);
  assert.deepEqual([s.x, s.y], [100, 50], 'clamped to bounds');
});
