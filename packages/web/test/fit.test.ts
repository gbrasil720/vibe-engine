import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fitScale } from '../src/fit.ts';

test('fitScale: fills the window keeping the aspect ratio; integer snaps only when it loses at most 10%', () => {
  assert.equal(fitScale(1920, 1080, 960, 540), 2);
  assert.equal(fitScale(1366, 768, 960, 540), 768 / 540); // altura manda
  assert.equal(fitScale(1366, 768, 960, 540, true), 768 / 540); // 1× perderia 30%: preenche
  assert.equal(fitScale(2000, 1100, 960, 540, true), 2); // 2,04 → 2
  assert.equal(fitScale(800, 600, 960, 540), 800 / 960); // menor que o jogo: encolhe
  assert.equal(fitScale(0, 0, 960, 540), 1);
});
