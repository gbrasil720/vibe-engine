/**
 * Overlay DOM da UI do jogo: desenha as entidades `Ui*` por cima do canvas.
 * Só lê o estado; clique e teclado viram `world.ui.click/navigate/confirm`
 * (o mesmo caminho de testes e agentes). Botões são <button> de verdade.
 */
import { UiAnchor, UiButton, UiFocus, UiFocused, UiImage, UiStack, UiText, sheetFrameRect, uiScope, uiVisible, type SpriteSheetMeta, type World } from '@vibe-engine/core';

export interface UiOverlay {
  render(world: World): void;
  destroy(): void;
}

const CORNERS: Record<string, [string, string, string]> = {
  // [left|right|center, top|bottom|middle, transform]
  'top-left': ['left', 'top', ''], top: ['center', 'top', 'translateX(-50%)'], 'top-right': ['right', 'top', ''],
  left: ['left', 'middle', 'translateY(-50%)'], center: ['center', 'middle', 'translate(-50%, -50%)'], right: ['right', 'middle', 'translateY(-50%)'],
  'bottom-left': ['left', 'bottom', ''], bottom: ['center', 'bottom', 'translateX(-50%)'], 'bottom-right': ['right', 'bottom', ''],
};

export function createUiOverlay(opts: { parent: HTMLElement; world: World; assets?: Record<string, string>; meta?: Record<string, SpriteSheetMeta>; font?: string }): UiOverlay {
  const root = document.createElement('div');
  root.style.cssText = `position:absolute;inset:0;pointer-events:none;font-family:${opts.font ?? 'ui-monospace, monospace'};color:#1a1a1a`;
  opts.parent.style.position ||= 'relative';
  opts.parent.appendChild(root);
  const nodes = new Map<string, { el: HTMLElement; key: string }>();
  const sizes = new Map<string, { w: number; h: number }>();
  for (const [id, url] of Object.entries(opts.assets ?? {})) {
    const img = new Image();
    img.onload = () => sizes.set(id, { w: img.naturalWidth, h: img.naturalHeight });
    img.src = url;
  }

  // Teclado: com um painel de foco aberto, setas/WASD navegam e Enter/Espaço confirmam (o jogo não recebe essas teclas).
  const keys = (e: KeyboardEvent) => {
    if (!uiScope(opts.world).trap) return;
    const dir = { ArrowUp: 'prev', KeyW: 'prev', ArrowLeft: 'prev', KeyA: 'prev', ArrowDown: 'next', KeyS: 'next', ArrowRight: 'next', KeyD: 'next' }[e.code] as 'prev' | 'next' | undefined;
    if (dir) opts.world.ui.navigate(dir);
    else if (e.code === 'Enter' || e.code === 'Space') { if (!e.repeat) opts.world.ui.confirm(); }
    else return;
    e.preventDefault();
    e.stopPropagation(); // o jogo (listeners na fase de bolha) não recebe; quem escuta na captura (desbloqueio de áudio) sim
  };
  addEventListener('keydown', keys, { capture: true });

  const element = (world: World, id: string): { el: HTMLElement; key: string } => {
    const e = world.entity(id);
    const key = e.has(UiButton) ? 'button' : e.has(UiImage) ? 'image' : 'div';
    let n = nodes.get(id);
    if (!n || n.key !== key) {
      n?.el.remove();
      const el = document.createElement(key === 'button' ? 'button' : 'div');
      el.dataset.ui = id;
      if (key === 'button') {
        el.style.cssText = 'pointer-events:auto;font:inherit;font-size:16px;padding:6px 18px;min-width:180px;background:#f4f4f2;color:#1a1a1a;border:1px solid #1a1a1a;cursor:pointer';
        el.addEventListener('click', (ev) => { ev.preventDefault(); if (world.exists(id)) opts.world.ui.click(id); });
        el.addEventListener('mousedown', (ev) => ev.stopPropagation()); // clique no menu não vira tiro
      }
      n = { el, key };
      nodes.set(id, n);
    }
    return n;
  };

  return {
    render(world) {
      const ui = world.query().filter((e) => e.has(UiAnchor) || e.has(UiStack) || e.has(UiText) || e.has(UiButton) || e.has(UiImage) || e.has(UiFocus));
      const ids = new Set(ui.map((e) => e.id));
      for (const [id, n] of nodes) if (!ids.has(id)) { n.el.remove(); nodes.delete(id); }
      for (const e of ui) {
        const { el } = element(world, e.id);
        const parentId = e.id.includes('/') ? e.id.slice(0, e.id.lastIndexOf('/')) : null;
        const parent = parentId && ids.has(parentId) ? element(world, parentId).el : root;
        if (el.parentElement !== parent) parent.appendChild(el);
        el.style.display = uiVisible(world, e.id) ? '' : 'none';

        if (e.has(UiAnchor) && parent === root) {
          const a = e.read(UiAnchor);
          const [h, v, transform] = CORNERS[a.corner]!;
          Object.assign(el.style, { position: 'absolute', left: '', right: '', top: '', bottom: '', transform });
          if (h === 'center') el.style.left = `calc(50% + ${a.offset.x}px)`; else el.style[h as 'left'] = `${a.margin + (h === 'left' ? a.offset.x : -a.offset.x)}px`;
          if (v === 'middle') el.style.top = `calc(50% + ${a.offset.y}px)`; else el.style[v as 'top'] = `${a.margin + (v === 'top' ? a.offset.y : -a.offset.y)}px`;
        }
        if (e.has(UiStack)) {
          const s = e.read(UiStack);
          Object.assign(el.style, { display: el.style.display === 'none' ? 'none' : 'flex', flexDirection: s.direction, gap: `${s.gap}px`, padding: `${s.padding}px`, alignItems: { center: 'center', start: 'flex-start', end: 'flex-end' }[s.align], background: s.background });
        }
        if (e.has(UiText) && !e.has(UiButton)) {
          const t = e.read(UiText);
          if (el.textContent !== t.text) el.textContent = t.text;
          Object.assign(el.style, { fontSize: `${t.size}px`, color: t.color, whiteSpace: 'pre' });
        }
        if (e.has(UiButton)) {
          const b = e.read(UiButton);
          if (el.textContent !== b.label) el.textContent = b.label;
          (el as HTMLButtonElement).disabled = b.disabled;
          const focused = e.has(UiFocused);
          el.style.background = focused ? '#1a1a1a' : '#f4f4f2';
          el.style.color = focused ? '#f4f4f2' : '#1a1a1a';
          el.style.opacity = b.disabled ? '0.4' : '1';
        }
        if (e.has(UiImage)) {
          const img = e.read(UiImage);
          const url = opts.assets?.[img.asset];
          const size = sizes.get(img.asset);
          const meta = opts.meta?.[img.asset];
          const frame = meta && size ? sheetFrameRect(meta, size.w, img.frame) : null;
          const w = img.width || frame?.width || size?.w || 0;
          const h = img.height || frame?.height || size?.h || 0;
          const scale = frame ? w / frame.width : 1;
          Object.assign(el.style, {
            width: `${w}px`, height: `${h}px`, imageRendering: 'pixelated', backgroundRepeat: 'no-repeat',
            backgroundImage: url ? `url(${url})` : '',
            backgroundSize: frame && size ? `${size.w * scale}px ${size.h * scale}px` : '100% 100%',
            backgroundPosition: frame ? `-${frame.x * scale}px -${frame.y * scale}px` : '0 0',
          });
        }
      }
      // Ordem de spawn dentro de cada pai. Só mexe no DOM se a ordem estiver errada:
      // reinserir um botão a cada frame cancela o clique (mousedown e mouseup em nós "diferentes").
      const byParent = new Map<Element, HTMLElement[]>();
      for (const e of ui) {
        const el = nodes.get(e.id)!.el;
        if (el.parentElement) byParent.set(el.parentElement, [...(byParent.get(el.parentElement) ?? []), el]);
      }
      for (const [parent, wanted] of byParent) {
        const actual = [...parent.children].filter((c) => wanted.includes(c as HTMLElement));
        if (actual.some((c, i) => c !== wanted[i])) for (const el of wanted) parent.appendChild(el);
      }
    },
    destroy() {
      removeEventListener('keydown', keys, { capture: true });
      root.remove();
    },
  };
}
