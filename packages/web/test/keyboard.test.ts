import { test } from 'node:test';
import assert from 'node:assert/strict';
import { defineInput } from '@vibe-engine/core';
import { actionsFromKeys } from '../src/keyboard.ts';

const map = defineInput({
  move: { type: 'axis', keyboard: { negative: ['ArrowLeft', 'KeyA'], positive: ['ArrowRight', 'KeyD'] } },
  jump: { type: 'button', keyboard: ['Space', 'ArrowUp'] },
  walk: { type: 'vector2', keyboard: { up: 'KeyW', down: 'KeyS', left: 'KeyA', right: 'KeyD' } },
  slot: { type: 'number', keyboard: { Digit1: 0, Digit2: 1 } },
  aim: { type: 'vector2' }, // sem teclado: não aparece
});

test('keys map to actions by type; opposite keys cancel out', () => {
  assert.deepEqual(actionsFromKeys(map, new Set()), { move: 0, jump: false, walk: [0, 0] });
  assert.deepEqual(actionsFromKeys(map, new Set(['KeyD', 'Space', 'KeyW', 'Digit2'])), { move: 1, jump: true, walk: [1, -1], slot: 1 });
  assert.deepEqual(actionsFromKeys(map, new Set(['ArrowLeft', 'ArrowRight'])).move, 0);
});
