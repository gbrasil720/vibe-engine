import { World, defineComponent, defineEvent, defineInput, defineScene, defineSystem, t } from '@vibe-engine/core';

const Counter = defineComponent('Counter', { value: t.int() });
const Ticked = defineEvent<{ value: number }>('test.ticked');
const controls = defineInput({ bump: { type: 'button' } });

const Count = defineSystem('test.count', {
  query: [Counter],
  update({ entities, input, emit }) {
    for (const e of entities) {
      const c = e.write(Counter);
      c.value += input.pressed('bump') ? 10 : 1;
      if (c.value % 5 === 0) emit(Ticked, { value: c.value });
    }
  },
});

const Boom = defineSystem('test.boom', {
  update({ time }) {
    if (time.tick === 3) throw new Error('kaboom'); // linha 20: o teste confere o source
  },
});

const counting = defineScene({ systems: [Count], setup: ({ spawn }) => spawn('counter', [Counter()]) });
const crashing = defineScene({ systems: [Boom] });

export function createWorld({ seed }: { seed: number }) {
  return new World({ seed, input: controls, scenes: { counting, crashing } });
}
