/** Legenda e regras comuns às fases (lista compartilhada, sem sufixo). */
export const platformerLegend = {
  legend: {
    '#': 'ground', '=': 'plank', P: 'player', o: 'coin', e: 'enemy', '^': 'spikes', F: 'flag',
    g: 'grass', b: 'bush', t: 'tree', m: 'mushroom',
  },
  needsBelow: { P: ['ground', 'plank'], e: ['ground', 'plank'], '^': ['ground', 'plank'], F: ['ground', 'plank'] },
  exactly: { P: 1, F: 1 },
};
