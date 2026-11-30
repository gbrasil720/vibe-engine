import { defineComponent, t } from '@vibe-engine/core';

export const Counter = defineComponent('Counter', { value: t.int({ doc: 'ticks counted' }) });
