# Game UI

UI elements are entities with components from `@vibe-engine/core`; the browser draws them as a DOM overlay (real `<button>` and `<input>`). Everything is state, so menus and HUDs are tested headless.

## Components

- `UiAnchor({ corner, margin, offset })`: `top-left`, `top`, `top-right`, `left`, `center`, `right`, `bottom-left`, `bottom`, `bottom-right`.
- `UiStack({ direction: 'column' | 'row', gap, padding, align, ... })`: a box that lays out its children.
- `UiText({ text, size, color })` (`size` 0 / `color` null = from the theme).
- `UiButton({ label, disabled })`, `UiImage({ asset, frame })`.
- `UiInput({ value, placeholder, maxLength, disabled })`: a text field; the typed text is `value`.
- `UiFocus({ trap })`: a panel that owns keyboard/gamepad focus (the last one opened wins). `UiFocused` marks the focused element.
- `UiStyle({ use: 'panel title' })`: named styles from the theme.

Build a panel as a prefab with `children`; children are `panel/name`. Hiding the parent hides the children.

```ts
export const PauseMenu = definePrefab('pause', () => ({
  components: [UiAnchor({ corner: 'center' }), UiStack({ gap: 8 }), UiStyle({ use: 'panel' }), UiFocus()],
  children: { resume: [UiButton({ label: 'Resume' })], quit: [UiButton({ label: 'Quit' })] },
}));
```

## Events and commands

- Clicks: `reads: [UiClicked]`, then `switch (entity)` on `'pause/resume'`, ... (stage `update`, so menus work while paused).
- Text: `UiChanged { entity, value }` on every change, `UiSubmitted { entity, value }` on Enter.
- Tests and tools: `world.ui.click(id)`, `navigate('next' | 'prev')`, `confirm()`, `focus(id)`, `type(id, fullText)`, `submit(id)`, `focused()`, `buttons()`. They apply at the start of the next tick and are recorded for replay.
- Showing values: derive the text from state every tick in an `update` system, or use `bindText('ui.hud-text', { 'hud/coins': (world) => String(...) })`, which returns a system to list in the scene (it writes only on change).

## Theme

`vibe.config.ts` → `ui: { font, color, styles }`. `styles` are named, like CSS classes, with `hover`, `pressed`, `focused`, `disabled` variants. Every button uses `button`, every text `text`, every field `input`; others via `UiStyle`. Properties: `font`, `size`, `weight`, `color`, `background`, `border`, `radius`, `padding`, `shadow`, `opacity`, `minWidth`, `letterSpacing`, `uppercase`, `textAlign`, `skin`, `skinScale`, `scale`, `enter` (`fade` | `pop` | `rise`), `transition` (ms).

- 9-slice skins: `skin: 'ui/button'` and `{ "slice": 3 }` (or `[top, right, bottom, left]`) in `assets/ui/button.meta.json`. Pixel-crisp only with an integer `skinScale` ≥ 2.
- Fonts: `assets/fonts/*.woff2|ttf`, referenced by id (`font: 'fonts/pixel'`).
- `vibe check` reports missing skins and fonts. The look is visual only: test the state, not the pixels.
