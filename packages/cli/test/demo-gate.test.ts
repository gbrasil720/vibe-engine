/** Demo gate (#44): o loop do agente roda no `pnpm check` para não apodrecer. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runDemoGate } from '../../../scripts/demo-gate.ts';

test('demo gate: the regression fails vibe test and diverges the replay; the fix passes check, test and replay', { timeout: 300_000 }, () => {
  const { steps } = runDemoGate();
  const exit = Object.fromEntries(steps.map((s) => [s.step, s.exitCode]));
  assert.deepEqual(
    { baseline: exit.baseline, testFails: exit['test-fails'], replayDiverges: exit['replay-diverges'], check: exit['check-passes'], testPasses: exit['test-passes'], replaySame: exit['replay-same'] },
    { baseline: 0, testFails: 1, replayDiverges: 1, check: 0, testPasses: 0, replaySame: 0 },
  );
});
