import assert from 'node:assert/strict';
import { gameTest } from '@vibe-engine/cli/test';
import { Counter } from '../src/counter.component.ts';
import { Ticked } from '../src/game.events.ts';

gameTest('the counter adds 1 per tick and 10 on bump', async ({ game }) => {
  await game.start({ scene: 'counting' });
  game.step(4);
  assert.equal(game.entity('counter').read(Counter).value, 4);
  game.input.press('bump');
  game.step(1);
  assert.equal(game.entity('counter').read(Counter).value, 14);
  game.until(() => game.events(Ticked).length === 2, { maxFrames: 10 });
  assert.deepEqual(game.events(Ticked).map((e) => e.payload.value), [15, 20]);
});
