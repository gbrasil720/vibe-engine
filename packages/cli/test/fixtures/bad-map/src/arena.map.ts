import { defineMap } from '@vibe-engine/core';

export default defineMap('arena', {
  legend: { '#': 'ground', e: 'enemy' },
  needsBelow: { e: 'ground' },
  rows: ['..e..', '##.##'], // o inimigo está em cima de um buraco
});
