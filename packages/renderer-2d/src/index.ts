/**
 * Renderer 2D com PixiJS (ADR-0006). Só lê o world: desenha Sprite, Tilemap e
 * posiciona a câmera. Nunca escreve estado, então não afeta determinismo.
 * Browser only: o headless nunca importa este pacote.
 */
import { Application, Assets, Container, Graphics, Rectangle, Sprite as PixiSprite, Texture } from 'pixi.js';
import { sheetFrameCount, sheetFrameRect, type SpriteSheetMeta, type World } from '@vibe-engine/core';
import { Camera2D, RigidBody2D, Sprite, Tilemap, Transform2D } from '@vibe-engine/2d';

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
  /** Filtro nearest para pixel art (sem borrar ao escalar). */
  pixelPerfect?: boolean;
}

export interface Renderer2D {
  /** `alpha` (0..1): fração do tick seguinte já decorrida; interpola posições entre ticks. */
  render(world: World, alpha?: number): void;
  /** Chamar antes de cada `world.step(1)`: guarda as posições do tick anterior (a interpolação parte delas). */
  beforeTick(world: World): void;
  /** Coordenadas da janela → mundo, pela câmera do último frame. */
  screenToWorld(clientX: number, clientY: number): { x: number; y: number };
  readonly canvas: HTMLCanvasElement;
  destroy(): void;
}

export async function createRenderer2D(opts: Renderer2DOptions): Promise<Renderer2D> {
  const app = new Application();
  // Sem roundPixels: arredondar câmera e cada sprite separado faz o alvo seguido tremer 1 px em
  // relação ao cenário. Com filtro nearest, a pixel art continua nítida em posição fracionária.
  await app.init({ width: opts.width, height: opts.height, background: opts.background ?? '#f4f4f2', antialias: !opts.pixelPerfect });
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
  let look = { x: 0, y: 0 };
  /** Posições no tick anterior e no atual, para interpolar (render a mais de 60 Hz fica liso). */
  let prevPos = new Map<string, { x: number; y: number; r: number }>();
  const positions = (world: World) => {
    const out = new Map<string, { x: number; y: number; r: number }>();
    for (const e of world.query(Transform2D)) { const t = e.read(Transform2D); out.set(e.id, { x: t.x, y: t.y, r: t.rotation }); }
    return out;
  };
  let lastMs = performance.now();
  let lastEventFrame = -1;
  const shakes: Array<{ amount: number; until: number; seconds: number }> = [];
  let clock = 0; // segundos de render, para o shake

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
    beforeTick(world) {
      prevPos = positions(world);
    },
    render(world, alpha = 1) {
      const now = performance.now();
      const dtFrame = Math.min(0.1, (now - lastMs) / 1000);
      lastMs = now;
      clock += dtFrame;
      const at = (id: string, tr: typeof Transform2D.Type) => {
        const a = prevPos.get(id);
        const b = { x: tr.x, y: tr.y, r: tr.rotation };
        // Sem posição anterior ou com salto grande (teletransporte, respawn): sem interpolar.
        if (!a || Math.abs(b.x - a.x) + Math.abs(b.y - a.y) > 48) return b;
        return { x: a.x + (b.x - a.x) * alpha, y: a.y + (b.y - a.y) * alpha, r: a.r + (b.r - a.r) * alpha };
      };
      // Eventos de shake emitidos desde o último frame.
      const from = lastEventFrame < 0 ? 0 : lastEventFrame;
      lastEventFrame = world.frame;
      for (const ev of world.observe({ entityIds: [], sinceFrame: from }).events) {
        if (ev.frame >= world.frame || ev.name !== 'camera.shake') continue;
        const p = ev.payload as { amount: number; seconds: number };
        shakes.push({ amount: p.amount, seconds: p.seconds, until: clock + p.seconds });
      }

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
        const p = at(e.id, tr);
        v.position.set(p.x, p.y);
        v.rotation = p.r;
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
      const followed = c.follow && world.exists(c.follow) && world.entity(c.follow).has(Transform2D) ? world.entity(c.follow) : null;
      const target = followed ? at(followed.id, followed.read(Transform2D)) : cam.has(Transform2D) ? cam.read(Transform2D) : { x: opts.width / 2, y: opts.height / 2 };
      // Lookahead: desliza para o lado em que o alvo anda.
      const vel = followed?.has(RigidBody2D) ? followed.read(RigidBody2D).velocity : { x: 0, y: 0 };
      const k = 1 - Math.exp(-dtFrame / 0.35);
      look = { x: look.x + (Math.sign(Math.round(vel.x / 20)) * c.lookahead.x - look.x) * k, y: look.y + (Math.sign(Math.round(vel.y / 20)) * c.lookahead.y - look.y) * k };
      const want = { x: target.x + c.offset.x + look.x, y: target.y + c.offset.y + look.y };
      if (!camera) camera = { ...want };
      // Deadzone: quanto o alvo saiu da área; smoothing: a câmera alcança com atraso.
      const goal = {
        x: Math.min(Math.max(camera.x, want.x - c.deadzone.x), want.x + c.deadzone.x),
        y: Math.min(Math.max(camera.y, want.y - c.deadzone.y), want.y + c.deadzone.y),
      };
      const s = c.smoothing > 0 ? 1 - Math.exp(-dtFrame / c.smoothing) : 1;
      camera.x += (goal.x - camera.x) * s;
      camera.y += (goal.y - camera.y) * s;
      const halfW = opts.width / 2 / c.zoom;
      const halfH = opts.height / 2 / c.zoom;
      if (c.bounds.width > 0) camera.x = Math.min(Math.max(camera.x, c.bounds.x + halfW), c.bounds.x + c.bounds.width - halfW);
      if (c.bounds.height > 0) camera.y = Math.min(Math.max(camera.y, c.bounds.y + halfH), c.bounds.y + c.bounds.height - halfH);
      // Shake: soma dos tremores ativos, decaindo até o fim de cada um.
      let shake = 0;
      for (let i = shakes.length - 1; i >= 0; i--) {
        const left = shakes[i]!.until - clock;
        if (left <= 0) { shakes.splice(i, 1); continue; }
        shake += shakes[i]!.amount * (left / shakes[i]!.seconds);
      }
      const sx = shake ? (Math.random() * 2 - 1) * shake : 0; // visual só: não toca a simulação
      const sy = shake ? (Math.random() * 2 - 1) * shake : 0;
      scene.scale.set(c.zoom);
      scene.position.set(opts.width / 2 - (camera.x + sx) * c.zoom, opts.height / 2 - (camera.y + sy) * c.zoom);
    },
    destroy() {
      app.destroy(true, { children: true });
    },
  };
}
