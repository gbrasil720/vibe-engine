import { defineEvent } from '@vibe-engine/core';

export const Ticked = defineEvent<{ value: number }>('test.ticked');
