import { defineComponent, t } from '@vibe-engine/core';

export const Player = defineComponent('Player', { speed: t.number({ default: 180 }), jump: t.number({ default: 460 }), coins: t.int() });
