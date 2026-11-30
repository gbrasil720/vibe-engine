import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_THEME, mergeTheme, themeCss } from '../src/ui-theme.ts';

test('the game theme merges over the default per style and per state', () => {
  const th = mergeTheme({ color: '#fff', styles: { button: { background: '#222', hover: { background: '#333' } }, title: { size: 40 } } });
  assert.equal(th.color, '#fff');
  assert.equal(th.font, DEFAULT_THEME.font);
  assert.equal(th.styles.button!.background, '#222');
  assert.equal(th.styles.button!.minWidth, 180, 'keeps default props not overridden');
  assert.deepEqual(th.styles.button!.hover, { background: '#333' });
  assert.deepEqual(th.styles.button!.focused, DEFAULT_THEME.styles.button!.focused);
  assert.equal(th.styles.title!.size, 40);
});

test('styles become classes; states share specificity and come in order (hover < focused < pressed < disabled)', () => {
  const css = themeCss({ styles: { title: { size: 40, uppercase: true, enter: 'pop' } } });
  assert.match(css, /\.vibe-ui \.vibe-s-title\{font-size:40px;text-transform:uppercase;animation:vibe-pop 180ms ease-out\}/);
  const order = ['hover', 'data-focused', ':active', ':disabled'].map((s) => css.indexOf(`.vibe-s-button:where(${s === 'hover' ? ':hover' : s === 'data-focused' ? '[data-focused]' : s}`));
  assert.ok(order.every((i, n) => i > 0 && (n === 0 || i > order[n - 1]!)), `order ${order}`);
});

test('skin: 9-slice border-image scaled for pixel art; font assets get a registered family', () => {
  const css = themeCss(
    { font: 'fonts/pixel', styles: { button: { skin: 'ui/button', skinScale: 3 } } },
    { images: { 'ui/button': '/b.png' }, meta: { 'ui/button': { slice: [2, 4, 2, 4] } }, fonts: { 'fonts/pixel': '/p.woff2' } },
  );
  assert.match(css, /border-width:6px 12px 6px 12px;border-image:url\("\/b\.png"\) 2 4 2 4 fill \/ 6px 12px 6px 12px stretch;image-rendering:pixelated;background:transparent/);
  assert.match(css, /\.vibe-ui\{font-family:"vibe-font-fonts-pixel", ui-monospace/);
  // Skin de um estado herda a escala da base.
  const states = themeCss({ styles: { button: { skin: 'ui/button', skinScale: 3, focused: { skin: 'ui/button' } } } }, { images: { 'ui/button': '/b.png' }, meta: { 'ui/button': { slice: 2 } } });
  assert.match(states, /\[data-focused\]\)\{[^}]*border-width:6px 6px 6px 6px/);
  // Skin sem meta (vibe check acusa): nada de border-image quebrado.
  assert.doesNotMatch(themeCss({ styles: { button: { skin: 'ui/x' } } }), /border-image:/);
  // Os fundos padrão (inclusive do foco) não pintam por baixo da skin.
  assert.doesNotMatch(css, /vibe-s-button[^}]*background:#/);
});
