import { defineSystem } from '@vibe-engine/core';
import { Counter } from './counter.component.ts';
import { Ticked } from './game.events.ts';

export const Count = defineSystem('test.count', {
  query: [Counter],
  update({ entities, input, emit }) {
    for (const e of entities) {
      const c = e.write(Counter);
      c.value += input.pressed('bump') ? 10 : 1;
      if (c.value % 5 === 0) emit(Ticked, { value: c.value });
    }
  },
});
