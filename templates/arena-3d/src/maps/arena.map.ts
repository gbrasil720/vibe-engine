import { defineMap } from '@vibe-engine/core';

/**
 * Arena em 3 camadas (de baixo para cima): chão, paredes/blocos e o que fica em cima.
 * Lê como vista de cima com a câmera embaixo: a primeira linha é o fundo (longe).
 * `vibe map show arena` mostra com coordenadas.
 */
export default defineMap('arena', {
  legend: { '#': 'grass', W: 'stone', B: 'crate', P: 'player', o: 'coin' },
  exactly: { P: 1 },
  // prettier-ignore
  layers: [
    [
      '##############',
      '##############',
      '##############',
      '##############',
      '##############',
      '##############',
      '##############',
      '##############',
      '##############',
      '##############',
    ],
    [
      'WWWWWWWWWWWWWW',
      'W..o....B...oW',
      'W...BB..B....W',
      'W...BB.......W',
      'W.o......o...W',
      'W.......WW...W',
      'W..B....WW.o.W',
      'W..B.........W',
      'W.....P.....oW',
      'WWWWWWWWWWWWWW',
    ],
    [
      'W............W',
      '........o.....',
      '....o.........',
      '..............',
      '..............',
      '........W.....',
      '...o....W.....',
      '..............',
      '..............',
      'W............W',
    ],
  ],
});
