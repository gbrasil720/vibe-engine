/**
 * Adapter de física 2D com Rapier, build deterministic (ADR-0006). O jogo não
 * importa o Rapier: escreve em RigidBody2D/Transform2D e lê eventos de contato.
 */
import RAPIER from '@dimforge/rapier2d-deterministic-compat';
import type { PhysicsStep, World } from '@vibe-engine/core';
import { Collider2D, CollisionEnter, CollisionExit, Grounded, RigidBody2D, Tilemap, Transform2D, TriggerEnter, TriggerExit, outlineIn, runsIn, solidMask } from './components.ts';

/**
 * Grupos de colisão (membros << 16 | filtro). Corpos sólidos batem no contorno do tilemap;
 * triggers enxergam o preenchimento; um não vê o "outro" lado do tilemap.
 */
const SOLID = 1, TRIGGER = 2, TILE_FILL = 4, TILE_EDGE = 8;
const GROUPS = {
  solid: (SOLID << 16) | (SOLID | TRIGGER | TILE_EDGE),
  trigger: (TRIGGER << 16) | (SOLID | TRIGGER | TILE_FILL),
  tileFill: (TILE_FILL << 16) | TRIGGER,
  tileEdge: (TILE_EDGE << 16) | SOLID,
};

export interface Physics2DOptions {
  /** px/s². Padrão: 980 para baixo (y cresce para baixo). */
  gravity?: { x: number; y: number };
  /** Escala px ↔ metros. O Rapier é calibrado para objetos de ~0,1–10 m. */
  pixelsPerMeter?: number;
}

interface Tracked {
  body: RAPIER.RigidBody;
  collider: RAPIER.Collider;
  colliderKey: string;
  bodyKey: string;
  /** Última posição escrita pela física: se o Transform2D mudar fora dela, foi teletransporte. */
  written: { x: number; y: number; rotation: number };
}

/** Lado do chunk de colisores do tilemap, em tiles: mudar tiles recria só os chunks tocados. */
const CHUNK = 32;

interface MapBody {
  body: RAPIER.RigidBody;
  /** Tamanho, posição e camadas sólidas: se mudar, recria tudo. */
  key: string;
  version: number;
  mask: Uint8Array;
  cols: number;
  chunks: RAPIER.Collider[][];
}

let ready: Promise<void> | null = null;

/** Carrega o WASM (uma vez por processo) e devolve o passo de física para `world.setPhysics`. */
export async function createPhysics2D(opts: Physics2DOptions = {}): Promise<PhysicsStep> {
  await (ready ??= RAPIER.init());
  const ppm = opts.pixelsPerMeter ?? 32;
  const g = opts.gravity ?? { x: 0, y: 980 };
  const rapier = new RAPIER.World({ x: g.x / ppm, y: g.y / ppm });
  // Contato previsto até ~0,3 m (≈10 px): quem cai rápido (7–8 px por tick) encosta no contorno antes de afundar nele.
  // Com a distância padrão (2 mm), o corpo entrava no chão e era empurrado de volta aos poucos (afunda e treme).
  rapier.integrationParameters.normalizedPredictionDistance = 0.3;
  const events = new RAPIER.EventQueue(true);
  const tracked = new Map<string, Tracked>();
  const owner = new Map<number, string>(); // collider handle → entity id
  /** Tilemaps: um corpo fixo com colliders por chunk (contorno + caixas por trecho); só os chunks com tiles mudados são recriados. */
  const maps = new Map<string, MapBody>();
  /**
   * Contatos com tilemaps por par de entidades. Um tilemap tem vários colliders (chunks, trechos):
   * o par conta como um contato só, então andar de um chunk para outro ou recriar o chunk embaixo
   * de alguém não gera enter/exit. `before`: quantos colliders tocavam no começo do tick.
   */
  const tilePairs = new Map<string, { a: string; b: string; sensor: boolean; handles: Set<number>; before: number | null; ca?: RAPIER.Collider; cb?: RAPIER.Collider }>();
  const forgetTile = (handle: number) => {
    for (const p of tilePairs.values()) if (p.handles.has(handle)) { p.before ??= p.handles.size; p.handles.delete(handle); }
  };
  const dropPairs = (id: string) => { for (const [k, p] of tilePairs) if (p.a === id || p.b === id) tilePairs.delete(k); };
  const removeChunk = (m: MapBody, ci: number) => {
    for (const c of m.chunks[ci] ?? []) { owner.delete(c.handle); forgetTile(c.handle); rapier.removeCollider(c, true); }
    m.chunks[ci] = [];
  };
  const buildChunk = (id: string, m: MapBody, tm: typeof Tilemap.Type, ci: number) => {
    const x0 = (ci % m.cols) * CHUNK, y0 = Math.floor(ci / m.cols) * CHUNK;
    const r = { x0, y0, x1: Math.min(tm.width, x0 + CHUNK), y1: Math.min(tm.height, y0 + CHUNK) };
    const out: RAPIER.Collider[] = [];
    // Corpos colidem com o contorno (sem emendas entre tiles: nada de enroscar em parede ou borda).
    const outline = outlineIn(m.mask, tm.width, tm.height, r);
    if (outline.segments.length) {
      const verts = new Float32Array(outline.vertices.flatMap((p) => [(p.x * tm.tileWidth) / ppm, (p.y * tm.tileHeight) / ppm]));
      const desc = RAPIER.ColliderDesc.polyline(verts, new Uint32Array(outline.segments.flat()), RAPIER.PolylineFlags.ORIENTED)
        .setFriction(0.5).setFrictionCombineRule(RAPIER.CoefficientCombineRule.Min)
        .setActiveEvents(RAPIER.ActiveEvents.COLLISION_EVENTS).setCollisionGroups(GROUPS.tileEdge);
      out.push(rapier.createCollider(desc, m.body));
    }
    // Triggers (balas, sensores) enxergam o preenchimento em caixas: segmento não tem espessura e bala rápida passaria entre ticks.
    for (const run of runsIn(m.mask, tm.width, r)) {
      const w = (run.length * tm.tileWidth) / 2;
      const h = tm.tileHeight / 2;
      const desc = RAPIER.ColliderDesc.cuboid(w / ppm, h / ppm)
        .setTranslation((run.cx * tm.tileWidth + w) / ppm, (run.cy * tm.tileHeight + h) / ppm)
        .setActiveEvents(RAPIER.ActiveEvents.COLLISION_EVENTS).setCollisionGroups(GROUPS.tileFill);
      out.push(rapier.createCollider(desc, m.body));
    }
    for (const c of out) owner.set(c.handle, id);
    m.chunks[ci] = out;
  };
  const removeMap = (id: string, despawned: boolean) => {
    const m = maps.get(id);
    if (!m) return;
    for (let ci = 0; ci < m.chunks.length; ci++) removeChunk(m, ci);
    if (despawned) dropPairs(id);
    rapier.removeRigidBody(m.body);
    maps.delete(id);
  };
  /** Cria o tilemap ou, se só os tiles mudaram, recria os chunks em que a máscara sólida mudou (e os vizinhos cuja borda depende dela). */
  const syncMap = (id: string, tm: typeof Tilemap.Type, tr: typeof Transform2D.Type) => {
    const key = JSON.stringify([tm.width, tm.height, tm.tileWidth, tm.tileHeight, tr.x, tr.y, tm.layers.map((l) => l.collides)]);
    let m = maps.get(id);
    if (m?.key === key && m.version === tm.version) return;
    const mask = solidMask(tm);
    const cols = Math.ceil(tm.width / CHUNK);
    if (!m || m.key !== key) {
      removeMap(id, false);
      m = { body: rapier.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(tr.x / ppm, tr.y / ppm)), key, version: tm.version, mask, cols, chunks: [] };
      maps.set(id, m);
      for (let ci = 0; ci < cols * Math.ceil(tm.height / CHUNK); ci++) buildChunk(id, m, tm, ci);
      return;
    }
    const dirty = new Set<number>();
    const mark = (cx: number, cy: number) => dirty.add(Math.floor(Math.min(cy, tm.height - 1) / CHUNK) * cols + Math.floor(Math.min(cx, tm.width - 1) / CHUNK));
    for (let i = 0; i < mask.length; i++) {
      if (mask[i] === m.mask[i]) continue;
      const cx = i % tm.width, cy = (i - cx) / tm.width;
      mark(cx, cy); mark(cx + 1, cy); mark(cx, cy + 1); // a célula e as bordas direita/de baixo dela, que podem ser do chunk vizinho
    }
    m.mask = mask;
    m.version = tm.version;
    for (const ci of [...dirty].sort((a, b) => a - b)) { removeChunk(m, ci); buildChunk(id, m, tm, ci); }
  };

  const remove = (id: string) => {
    const t = tracked.get(id);
    if (!t) return;
    owner.delete(t.collider.handle);
    dropPairs(id);
    rapier.removeRigidBody(t.body); // remove também o collider
    tracked.delete(id);
  };

  const create = (world: World, id: string) => {
    const e = world.entity(id);
    const tr = e.read(Transform2D);
    const rb = e.has(RigidBody2D) ? e.read(RigidBody2D) : null;
    const col = e.read(Collider2D);
    const type = rb?.type ?? 'fixed';
    const desc = type === 'dynamic' ? RAPIER.RigidBodyDesc.dynamic() : type === 'kinematic' ? RAPIER.RigidBodyDesc.kinematicVelocityBased() : RAPIER.RigidBodyDesc.fixed();
    desc.setTranslation(tr.x / ppm, tr.y / ppm).setRotation(tr.rotation);
    if (rb) {
      desc.setGravityScale(rb.gravityScale).setCcdEnabled(rb.ccd);
      if (rb.lockRotation) desc.lockRotations();
    }
    const body = rapier.createRigidBody(desc);
    const shape = col.shape === 'circle' ? RAPIER.ColliderDesc.ball(col.radius / ppm)
      : col.shape === 'capsule' ? RAPIER.ColliderDesc.capsule(Math.max(0, col.height / 2 - col.radius) / ppm, col.radius / ppm)
      : RAPIER.ColliderDesc.cuboid(col.width / 2 / ppm, col.height / 2 / ppm);
    shape.setTranslation(col.offset.x / ppm, col.offset.y / ppm).setSensor(col.trigger).setFriction(col.friction).setRestitution(col.restitution)
      // Atrito pelo mínimo: `friction: 0` no player desliza em qualquer parede (pela média, raspava devagar).
      .setFrictionCombineRule(RAPIER.CoefficientCombineRule.Min)
      .setDensity(col.density).setActiveEvents(RAPIER.ActiveEvents.COLLISION_EVENTS)
      // Sensores também detectam corpos fixos/cinemáticos (moeda parada × plataforma móvel).
      .setActiveCollisionTypes(RAPIER.ActiveCollisionTypes.DEFAULT | RAPIER.ActiveCollisionTypes.KINEMATIC_FIXED | RAPIER.ActiveCollisionTypes.KINEMATIC_KINEMATIC)
      .setCollisionGroups(col.trigger ? GROUPS.trigger : GROUPS.solid);
    const collider = rapier.createCollider(shape, body);
    owner.set(collider.handle, id);
    tracked.set(id, { body, collider, colliderKey: JSON.stringify(col), bodyKey: JSON.stringify([type, rb?.gravityScale, rb?.lockRotation, rb?.ccd]), written: { x: tr.x, y: tr.y, rotation: tr.rotation } });
  };

  /** Metade da altura do collider abaixo do centro do corpo, em metros (para o teste de chão). */
  const bottom = (col: typeof Collider2D.Type) => (col.offset.y + (col.shape === 'circle' ? col.radius : col.height / 2)) / ppm;

  return {
    id: 'physics-2d',
    step({ world, dt, emit }) {
      rapier.timestep = dt;

      // 1. Sincroniza entidades → corpos, em ordem de spawn (determinístico).
      const alive = new Set<string>();
      for (const e of world.query(Transform2D, Collider2D)) {
        alive.add(e.id);
        const rb = e.has(RigidBody2D) ? e.read(RigidBody2D) : null;
        const t = tracked.get(e.id);
        const bodyKey = JSON.stringify([rb?.type ?? 'fixed', rb?.gravityScale, rb?.lockRotation, rb?.ccd]);
        if (t && (t.colliderKey !== JSON.stringify(e.read(Collider2D)) || t.bodyKey !== bodyKey)) remove(e.id); // forma ou tipo mudou: recria
        if (!tracked.has(e.id)) create(world, e.id);
        const { body, written } = tracked.get(e.id)!;
        const tr = e.read(Transform2D);
        if (tr.x !== written.x || tr.y !== written.y || tr.rotation !== written.rotation) {
          body.setTranslation({ x: tr.x / ppm, y: tr.y / ppm }, true);
          body.setRotation(tr.rotation, true);
          tracked.get(e.id)!.written = { x: tr.x, y: tr.y, rotation: tr.rotation };
        }
        if (rb && rb.type !== 'fixed') {
          body.setLinvel({ x: rb.velocity.x / ppm, y: rb.velocity.y / ppm }, true);
          body.setAngvel(rb.angularVelocity, true);
        }
      }
      for (const id of [...tracked.keys()]) if (!alive.has(id)) remove(id);

      const mapsAlive = new Set<string>();
      for (const e of world.query(Transform2D, Tilemap)) {
        mapsAlive.add(e.id);
        alive.add(e.id);
        syncMap(e.id, e.read(Tilemap), e.read(Transform2D));
      }
      for (const id of [...maps.keys()]) if (!mapsAlive.has(id)) removeMap(id, true);

      // 2. Passo.
      rapier.step(events);

      // 3. Eventos de contato, em ordem estável (a, b pela ordem de spawn).
      const order = new Map([...alive].map((id, i) => [id, i]));
      const contacts: Array<{ started: boolean; a: string; b: string; sensor: boolean; ca: RAPIER.Collider; cb: RAPIER.Collider }> = [];
      events.drainCollisionEvents((h1, h2, started) => {
        let a = owner.get(h1);
        let b = owner.get(h2);
        if (a === undefined || b === undefined) return; // collider removido neste tick
        let ca = rapier.getCollider(h1);
        let cb = rapier.getCollider(h2);
        if ((order.get(a) ?? 0) > (order.get(b) ?? 0)) [a, b, ca, cb] = [b, a, cb, ca];
        const sensor = ca.isSensor() || cb.isSensor();
        if (!maps.has(a) && !maps.has(b)) { contacts.push({ started, a, b, sensor, ca, cb }); return; }
        const k = `${a}\u0000${b}`;
        let p = tilePairs.get(k);
        if (!p) tilePairs.set(k, (p = { a, b, sensor, handles: new Set(), before: null }));
        p.before ??= p.handles.size;
        const tile = maps.has(a) ? ca : cb;
        if (started) { p.handles.add(tile.handle); p.ca = ca; p.cb = cb; } else p.handles.delete(tile.handle);
      });
      for (const [k, p] of tilePairs) {
        if (p.before === null) continue;
        if (p.before === 0 && p.handles.size > 0) contacts.push({ started: true, a: p.a, b: p.b, sensor: p.sensor, ca: p.ca!, cb: p.cb! });
        if (p.before > 0 && p.handles.size === 0) contacts.push({ started: false, a: p.a, b: p.b, sensor: p.sensor, ca: p.ca!, cb: p.cb! });
        p.before = null;
        if (p.handles.size === 0) tilePairs.delete(k);
      }
      contacts.sort((x, y) => (order.get(x.a)! - order.get(y.a)!) || (order.get(x.b)! - order.get(y.b)!) || Number(y.started) - Number(x.started));
      for (const c of contacts) {
        if (c.sensor) emit(c.started ? TriggerEnter : TriggerExit, { a: c.a, b: c.b });
        else if (!c.started) emit(CollisionExit, { a: c.a, b: c.b });
        else {
          let normal = { x: 0, y: 0 };
          rapier.contactPair(c.ca, c.cb, (manifold, flipped) => {
            const n = manifold.normal();
            normal = flipped ? { x: -n.x, y: -n.y } : { x: n.x, y: n.y };
          });
          emit(CollisionEnter, { a: c.a, b: c.b, normal });
        }
      }

      // 4. Corpos → componentes, e Grounded (raio curto para baixo, só contra sólidos).
      for (const e of world.query(Transform2D, Collider2D, RigidBody2D)) {
        const t = tracked.get(e.id)!;
        const rb = e.write(RigidBody2D);
        if (rb.type === 'fixed') continue;
        const p = t.body.translation();
        const v = t.body.linvel();
        const tr = e.write(Transform2D);
        tr.x = p.x * ppm;
        tr.y = p.y * ppm;
        tr.rotation = t.body.rotation();
        t.written = { x: tr.x, y: tr.y, rotation: tr.rotation };
        rb.velocity = { x: v.x * ppm, y: v.y * ppm };
        rb.angularVelocity = t.body.angvel();
        if (rb.type !== 'dynamic') continue;
        const ray = new RAPIER.Ray({ x: p.x, y: p.y + bottom(e.read(Collider2D)) - 0.01 }, { x: 0, y: 1 });
        const hit = rapier.castRay(ray, 0.06, true, undefined, undefined, t.collider, undefined, (c) => !c.isSensor());
        const grounded = hit !== null && v.y >= -0.01;
        if (grounded && !e.has(Grounded)) e.add(Grounded());
        if (!grounded && e.has(Grounded)) e.remove(Grounded);
      }
    },
  };
}
