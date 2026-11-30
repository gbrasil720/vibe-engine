import { test } from 'node:test';
import assert from 'node:assert/strict';
import { defineMap } from '@vibe-engine/core';

const legend = { '#': 'ground', '=': 'plank', P: 'player', o: 'coin', e: 'enemy' };

test('defineMap: queries by name or character, runs, neighbors, toString with a ruler', () => {
  const m = defineMap('test-level', {
    legend,
    rows: [
      '.o..o.',
      '.P..e.',
      '##.===',
    ],
    needsBelow: { P: 'ground', e: ['ground', 'plank'] },
    exactly: { P: 1 },
  });
  assert.deepEqual([m.width, m.height, m.depth], [6, 3, 1]);
  assert.equal(m.at(1, 1), 'P');
  assert.equal(m.kind(4, 2), 'plank');
  assert.equal(m.at(99, 0), '.', 'outside is empty');
  assert.deepEqual(m.cells('coin').map((c) => [c.x, c.y]), [[1, 0], [4, 0]]);
  assert.deepEqual(m.runs(['ground', 'plank']).map((r) => [r.x, r.y, r.length]), [[0, 2, 2], [3, 2, 3]]);
  assert.deepEqual(m.runs('#=').map((r) => r.length), [2, 3], 'characters work too');
  assert.deepEqual(m.neighbors(4, 2, 'plank'), { left: true, right: true, up: false, down: false });
  assert.equal(m.toString().split('\n')[0], '  012345');
  assert.match(m.toString(), /^1 \.P\.\.e\.$/m);
});

test('defineMap: 3D layers share the API; z picks the layer', () => {
  const m = defineMap('arena', { legend: { '#': 'block', P: 'player' }, layers: [['###', '###'], ['P..', '..#']] });
  assert.equal(m.depth, 2);
  assert.deepEqual(m.cells('block').map((c) => [c.x, c.y, c.z]), [[0, 0, 0], [1, 0, 0], [2, 0, 0], [0, 1, 0], [1, 1, 0], [2, 1, 0], [2, 1, 1]]);
  assert.equal(m.runs('block', 1).length, 1);
  assert.match(m.toString(), /layer 1/);
});

test('defineMap: errors name the row, column and file', () => {
  assert.throws(() => defineMap('bad', { legend, rows: ['.x.', '###'] }), /map 'bad': row 0 col 1: unknown character 'x' \(legend: # = P o e, empty: \. or space\) \(at test\/map.test.ts:\d+\)/);
  assert.throws(() => defineMap('bad', { legend, rows: ['....', '###'] }), /row 1 has 3 columns, expected 4/);
  assert.throws(() => defineMap('bad', { legend, rows: ['.e.', '#.#'], needsBelow: { e: ['ground', 'plank'] } }), /row 0 col 1: 'e' \(enemy\) needs ground\/plank below it/);
  assert.throws(() => defineMap('bad', { legend, rows: ['...', '###'], exactly: { P: 1 } }), /expected exactly 1 'P' \(player\), found 0/);
  assert.throws(() => defineMap('Bad', { legend, rows: ['.'] }), /kebab-case/);
});
