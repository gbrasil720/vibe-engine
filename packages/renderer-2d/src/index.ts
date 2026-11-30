/**
 * Renderer 2D com PixiJS (ADR-0006). Só lê o world: desenha cada entidade com
 * Transform2D + Sprite e posiciona a câmera. Nunca escreve estado, então não
 * afeta determinismo. Browser only: o headless nunca importa este pacote.
 */
import { Application, Assets, Container, Graphics, Sprite as PixiSprite, Texture } from 'pixi.js';
import type { World } from '@vibe-engine/core';
import { Camera2D, Sprite, Transform2D } from '@vibe-engine/2d';

export interface Renderer2DOptions {
  /** Onde o canvas entra. */
  parent: HTMLElement;
  width: number;
  height: number;
  background?: string;
  /** id lógico → URL. Enquanto o asset registry (#15) não existe, o jogo passa o mapa. */
  assets?: Record<string, string>;
  /** Escala inteira para pixel art (feature map §3). */
  pixelPerfect?: boolean;
}

export interface Renderer2D {
  render(world: World): void;
  /** Coordenadas da janela → mundo, pela câmera do último frame. */
  screenToWorld(clientX: number, clientY: number): { x: number; y: number };
  readonly canvas: HTMLCanvasElement;
  destroy(): void;
}

export async function createRenderer2D(opts: Renderer2DOptions): Promise<Renderer2D> {
  const app = new Application();
  await app.init({ width: opts.width, height: opts.height, background: opts.background ?? '#f4f4f2', antialias: !opts.pixelPerfect, roundPixels: !!opts.pixelPerfect });
  opts.parent.appendChild(app.canvas);
  const textures = new Map<string, Texture>();
  await Promise.all(Object.entries(opts.assets ?? {}).map(async ([id, url]) => {
    const texture = await Assets.load<Texture>(url);
    if (opts.pixelPerfect) texture.source.scaleMode = 'nearest'; // pixel art nítido ao escalar
    textures.set(id, texture);
  }));

  const scene = new Container();
  scene.sortableChildren = true;
  app.stage.addChild(scene);
  const views = new Map<string, { view: Graphics | PixiSprite; key: string }>();

  return {
    canvas: app.canvas,
    screenToWorld(clientX, clientY) {
      const rect = app.canvas.getBoundingClientRect();
      const sx = ((clientX - rect.left) * opts.width) / rect.width;
      const sy = ((clientY - rect.top) * opts.height) / rect.height;
      return { x: (sx - scene.position.x) / scene.scale.x, y: (sy - scene.position.y) / scene.scale.y };
    },
    render(world) {
      const seen = new Set<string>();
      for (const e of world.query(Transform2D, Sprite)) {
        seen.add(e.id);
        const s = e.read(Sprite);
        const tr = e.read(Transform2D);
        const texture = s.asset ? textures.get(s.asset) : undefined;
        if (s.asset && !texture) throw new Error(`renderer-2d: sprite '${e.id}' uses asset '${s.asset}', which was not given in assets`);
        const key = texture ? 't' : `g:${s.color}:${s.width}:${s.height}:${s.anchor.x}:${s.anchor.y}`;
        let entry = views.get(e.id);
        // Trocar `asset` (animação por frames) só troca a textura, sem recriar a view.
        if (entry && key === 't' && entry.view instanceof PixiSprite && entry.view.texture !== texture) entry.view.texture = texture!;
        if (!entry || entry.key !== key) {
          entry?.view.destroy();
          const view = texture ? new PixiSprite(texture) : new Graphics().rect(-s.anchor.x * s.width, -s.anchor.y * s.height, s.width, s.height).fill(s.color);
          if (view instanceof PixiSprite) view.anchor.set(s.anchor.x, s.anchor.y);
          scene.addChild(view);
          entry = { view, key };
          views.set(e.id, entry);
        }
        const v = entry.view;
        v.position.set(tr.x, tr.y);
        v.rotation = tr.rotation;
        v.scale.set(tr.scaleX * (s.flipX ? -1 : 1), tr.scaleY);
        if (v instanceof PixiSprite) v.anchor.set(s.anchor.x, s.anchor.y);
        v.alpha = s.alpha;
        v.zIndex = s.layer;
        v.visible = e.visible;
      }
      for (const [id, entry] of views) {
        if (seen.has(id)) continue;
        entry.view.destroy();
        views.delete(id);
      }

      // Câmera: centro da tela no alvo, respeitando limites.
      const cam = world.query(Camera2D)[0];
      if (!cam) { scene.position.set(0, 0); scene.scale.set(1); return; }
      const c = cam.read(Camera2D);
      const target = c.follow && world.exists(c.follow) && world.entity(c.follow).has(Transform2D) ? world.entity(c.follow).read(Transform2D) : cam.has(Transform2D) ? cam.read(Transform2D) : { x: opts.width / 2, y: opts.height / 2 };
      const halfW = opts.width / 2 / c.zoom;
      const halfH = opts.height / 2 / c.zoom;
      let cx = target.x + c.offset.x;
      let cy = target.y + c.offset.y;
      if (c.bounds.width > 0) cx = Math.min(Math.max(cx, c.bounds.x + halfW), c.bounds.x + c.bounds.width - halfW);
      if (c.bounds.height > 0) cy = Math.min(Math.max(cy, c.bounds.y + halfH), c.bounds.y + c.bounds.height - halfH);
      scene.scale.set(c.zoom);
      scene.position.set(opts.width / 2 - cx * c.zoom, opts.height / 2 - cy * c.zoom);
      if (opts.pixelPerfect) scene.position.set(Math.round(scene.position.x), Math.round(scene.position.y));
    },
    destroy() {
      app.destroy(true, { children: true });
    },
  };
}
