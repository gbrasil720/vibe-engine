/**
 * Renderer 2D com PixiJS (ADR-0006). Só lê o world: desenha Sprite, Tilemap e
 * posiciona a câmera. Nunca escreve estado, então não afeta determinismo.
 * Browser only: o headless nunca importa este pacote.
 */
import { Application, Assets, Container, Graphics, Rectangle, Sprite as PixiSprite, Texture } from 'pixi.js';
import { sheetFrameCount, sheetFrameRect, type SpriteSheetMeta, type World } from '@vibe-engine/core';
import { Camera2D, Sprite, Tilemap, Transform2D } from '@vibe-engine/2d';

export interface Renderer2DOptions {
  /** Onde o canvas entra. */
  parent: HTMLElement;
  width: number;
  height: number;
  background?: string;
  /** id → URL (`assetUrls(import.meta.glob(...))`). */
  assets?: Record<string, string>;
  /** id → `.meta.json` das folhas de sprites (`assetMetas(import.meta.glob(...))`). */
  meta?: Record<string, SpriteSheetMeta>;
  /** Escala inteira e filtro nearest para pixel art. */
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
    if (opts.pixelPerfect) texture.source.scaleMode = 'nearest';
    textures.set(id, texture);
  }));

  // Frames de folhas de sprites, recortados uma vez.
  const frames = new Map<string, Texture>();
  const frameTexture = (asset: string, index: number, who: string): Texture => {
    const base = textures.get(asset);
    if (!base) throw new Error(`renderer-2d: ${who} uses asset '${asset}', which was not given in assets`);
    const meta = opts.meta?.[asset];
    if (!meta) return base;
    const key = `${asset}#${index}`;
    let tex = frames.get(key);
    if (!tex) {
      const count = sheetFrameCount(meta, base.width, base.height);
      if (index >= count) throw new Error(`renderer-2d: ${who} asks frame ${index} of '${asset}', which has ${count} frames`);
      const r = sheetFrameRect(meta, base.width, index);
      tex = new Texture({ source: base.source, frame: new Rectangle(r.x, r.y, r.width, r.height) });
      frames.set(key, tex);
    }
    return tex;
  };

  const scene = new Container();
  scene.sortableChildren = true;
  app.stage.addChild(scene);
  const views = new Map<string, { view: Graphics | PixiSprite; key: string }>();
  const maps = new Map<string, { view: Container; key: string }>();
  /** Animação atual de cada entidade e o tick em que começou (visual; o estado só guarda o nome). */
  const anims = new Map<string, { name: string; start: number }>();
  let camera: { x: number; y: number } | null = null;

  const spriteFrame = (world: World, id: string, s: typeof Sprite.Type): number => {
    if (!s.animation) { anims.delete(id); return s.frame; }
    const meta = opts.meta?.[s.asset];
    const clip = meta?.animations?.[s.animation];
    if (!clip) throw new Error(`renderer-2d: sprite '${id}' plays animation '${s.animation}', which '${s.asset}' does not have (has: ${Object.keys(meta?.animations ?? {}).join(', ') || 'none; add animations to its .meta.json'})`);
    let a = anims.get(id);
    if (!a || a.name !== s.animation) anims.set(id, (a = { name: s.animation, start: world.frame }));
    const step = Math.floor(((world.frame - a.start) * world.dt) * (clip.fps ?? 10));
    const i = clip.loop === false ? Math.min(step, clip.frames.length - 1) : step % clip.frames.length;
    return clip.frames[i]!;
  };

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
        const texture = s.asset ? frameTexture(s.asset, spriteFrame(world, e.id, s), `sprite '${e.id}'`) : undefined;
        const key = texture ? 't' : `g:${s.color}:${s.width}:${s.height}:${s.anchor.x}:${s.anchor.y}`;
        let entry = views.get(e.id);
        // Trocar frame ou asset só troca a textura, sem recriar a view.
        if (entry && key === 't' && entry.view instanceof PixiSprite && entry.view.texture !== texture) entry.view.texture = texture!;
        if (!entry || entry.key !== key) {
          entry?.view.destroy();
          const view = texture ? new PixiSprite(texture) : new Graphics().rect(-s.anchor.x * s.width, -s.anchor.y * s.height, s.width, s.height).fill(s.color);
          scene.addChild(view);
          entry = { view, key };
          views.set(e.id, entry);
        }
        const v = entry.view;
        if (v instanceof PixiSprite) v.anchor.set(s.anchor.x, s.anchor.y);
        v.position.set(tr.x, tr.y);
        v.rotation = tr.rotation;
        v.scale.set(tr.scaleX * (s.flipX ? -1 : 1), tr.scaleY);
        v.alpha = s.alpha;
        v.zIndex = s.layer;
        v.visible = e.visible;
      }
      for (const [id, entry] of views) {
        if (seen.has(id)) continue;
        entry.view.destroy();
        views.delete(id);
        anims.delete(id);
      }

      // Tilemaps: um container por mapa, redesenhado quando `version` muda.
      const seenMaps = new Set<string>();
      for (const e of world.query(Transform2D, Tilemap)) {
        seenMaps.add(e.id);
        const tm = e.read(Tilemap);
        const tr = e.read(Transform2D);
        const key = `${tm.version}:${tm.tileset}:${tm.width}x${tm.height}`;
        let entry = maps.get(e.id);
        if (!entry || entry.key !== key) {
          entry?.view.destroy({ children: true });
          const view = new Container();
          view.sortableChildren = true;
          for (const layer of tm.layers) {
            const box = new Container();
            box.zIndex = layer.z;
            layer.tiles.forEach((frame, i) => {
              if (frame < 0) return;
              const tile = new PixiSprite(frameTexture(tm.tileset, frame, `tilemap '${e.id}'`));
              tile.position.set((i % tm.width) * tm.tileWidth, Math.floor(i / tm.width) * tm.tileHeight);
              box.addChild(tile);
            });
            view.addChild(box);
          }
          scene.addChild(view);
          entry = { view, key };
          maps.set(e.id, entry);
        }
        entry.view.position.set(tr.x, tr.y);
        entry.view.visible = e.visible;
      }
      for (const [id, entry] of maps) {
        if (seenMaps.has(id)) continue;
        entry.view.destroy({ children: true });
        maps.delete(id);
      }

      // Câmera: o alvo anda livre dentro da deadzone; fora dela, a câmera acompanha. Depois, limites.
      const cam = world.query(Camera2D)[0];
      if (!cam) { scene.position.set(0, 0); scene.scale.set(1); camera = null; return; }
      const c = cam.read(Camera2D);
      const target = c.follow && world.exists(c.follow) && world.entity(c.follow).has(Transform2D) ? world.entity(c.follow).read(Transform2D) : cam.has(Transform2D) ? cam.read(Transform2D) : { x: opts.width / 2, y: opts.height / 2 };
      const want = { x: target.x + c.offset.x, y: target.y + c.offset.y };
      if (!camera) camera = { ...want };
      camera.x = Math.min(Math.max(camera.x, want.x - c.deadzone.x), want.x + c.deadzone.x);
      camera.y = Math.min(Math.max(camera.y, want.y - c.deadzone.y), want.y + c.deadzone.y);
      const halfW = opts.width / 2 / c.zoom;
      const halfH = opts.height / 2 / c.zoom;
      if (c.bounds.width > 0) camera.x = Math.min(Math.max(camera.x, c.bounds.x + halfW), c.bounds.x + c.bounds.width - halfW);
      if (c.bounds.height > 0) camera.y = Math.min(Math.max(camera.y, c.bounds.y + halfH), c.bounds.y + c.bounds.height - halfH);
      scene.scale.set(c.zoom);
      scene.position.set(opts.width / 2 - camera.x * c.zoom, opts.height / 2 - camera.y * c.zoom);
      if (opts.pixelPerfect) scene.position.set(Math.round(scene.position.x), Math.round(scene.position.y));
    },
    destroy() {
      app.destroy(true, { children: true });
    },
  };
}
