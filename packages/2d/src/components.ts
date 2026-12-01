/** Componentes 2D (RFC-001; feature map §3 e §8). Unidades: pixels, segundos, radianos; y cresce para baixo. */
import { defineComponent, defineEvent, t, uniformsField, type EntityRef, type ComponentDef, type World } from '@vibe-engine/core';

export const Transform2D = defineComponent('Transform2D', {
  x: t.number({ unit: 'px' }),
  y: t.number({ unit: 'px' }),
  rotation: t.number({ unit: 'rad' }),
  scaleX: t.number({ default: 1 }),
  scaleY: t.number({ default: 1 }),
});

export const RigidBody2D = defineComponent('RigidBody2D', {
  type: t.enum(['dynamic', 'kinematic', 'fixed'], { default: 'dynamic' }),
  velocity: t.vec2({ doc: 'px/s; systems escrevem, a física atualiza depois do passo' }),
  angularVelocity: t.number({ unit: 'rad/s' }),
  gravityScale: t.number({ default: 1 }),
  lockRotation: t.boolean({ default: true, doc: 'personagens não tombam' }),
  ccd: t.boolean({ default: false, doc: 'detecção contínua: objetos rápidos não atravessam paredes finas' }),
});

const colliderFields = {
  shape: t.enum(['box', 'circle', 'capsule'], { default: 'box' }),
  width: t.number({ default: 16, min: 0, unit: 'px' }),
  height: t.number({ default: 16, min: 0, unit: 'px' }),
  radius: t.number({ default: 8, min: 0, unit: 'px' }),
  offset: t.vec2(),
  trigger: t.boolean({ default: false, doc: 'sensor: detecta sobreposição, não colide' }),
  friction: t.number({ default: 0.5, min: 0 }),
  restitution: t.number({ default: 0, min: 0 }),
  density: t.number({ default: 1, min: 0 }),
};

const ColliderBase = defineComponent('Collider2D', colliderFields);
type ColliderValues = Partial<typeof ColliderBase.Type>;

/** `Collider2D.box({ width, height })`, `Collider2D.circle({ radius })`, `Collider2D.capsule({ height, radius })`. */
export const Collider2D = Object.assign(ColliderBase, {
  box: (v: Omit<ColliderValues, 'shape'> = {}) => ColliderBase({ ...v, shape: 'box' }),
  circle: (v: Omit<ColliderValues, 'shape'> = {}) => ColliderBase({ ...v, shape: 'circle' }),
  capsule: (v: Omit<ColliderValues, 'shape'> = {}) => ColliderBase({ ...v, shape: 'capsule' }),
});

/** Tag que a física põe/tira: o corpo está apoiado em algo sólido embaixo. */
export const Grounded = defineComponent('Grounded', {});

export interface ContactPayload { a: string; b: string }
export const TriggerEnter = defineEvent<ContactPayload>('physics.trigger-enter');
export const TriggerExit = defineEvent<ContactPayload>('physics.trigger-exit');
export const CollisionEnter = defineEvent<ContactPayload & { normal: { x: number; y: number } }>('physics.collision-enter');
export const CollisionExit = defineEvent<ContactPayload>('physics.collision-exit');

/**
 * Ordena os dois lados de um contato: `[lado com o componente, outro lado]`,
 * ou null se nenhum dos dois tiver. Ignora entidades que já saíram.
 */
export function pairWith(world: World, hit: ContactPayload, component: ComponentDef<any>): [EntityRef, EntityRef] | null {
  if (!world.exists(hit.a) || !world.exists(hit.b)) return null;
  const a = world.entity(hit.a);
  const b = world.entity(hit.b);
  if (a.has(component)) return [a, b];
  if (b.has(component)) return [b, a];
  return null;
}

/**
 * Visual de uma entidade 2D. Fica no pacote 2d (sem Pixi) porque systems de
 * gameplay escrevem nele (`flipX`, `animation`) e precisam rodar headless.
 * Sem `asset`, o renderer desenha um retângulo `color` de `width`×`height`.
 */
export const Sprite = defineComponent('Sprite', {
  asset: t.asset('image', { doc: "id lógico do asset (ex.: 'sprites/slime'); vazio = retângulo de cor" }),
  color: t.color({ default: '#5a5a5a' }),
  width: t.number({ default: 16, min: 0, unit: 'px' }),
  height: t.number({ default: 16, min: 0, unit: 'px' }),
  anchor: t.vec2({ default: { x: 0.5, y: 0.5 } }),
  flipX: t.boolean(),
  alpha: t.number({ default: 1, min: 0, max: 1 }),
  layer: t.int({ doc: 'maior desenha por cima' }),
  /** Folha de sprites (`.meta.json` com `frame`): frame mostrado quando não há `animation`. */
  frame: t.int({ min: 0 }),
  /**
   * Animação do `.meta.json` da folha (`'walk'`). Trocar o nome recomeça do primeiro frame.
   * O frame é escolhido no render (visual, não muda o estado); o nome é estado e dá para testar.
   */
  animation: t.string(),
});

/**
 * Shader no sprite (#125): um filtro (`flash`, `outline`, `dissolve`, `palette`... ou um
 * `*.shader.ts`). Systems escrevem os uniforms (`uniforms.amount = hit / 10`), então o
 * efeito é estado: aparece no observe e dá para testar headless. O renderer só lê.
 */
export const SpriteShader = defineComponent('SpriteShader', {
  shader: t.string({ doc: "id de um shader 'filter' (preset ou *.shader.ts)" }),
  uniforms: uniformsField(),
});

/**
 * Grade de tiles, com origem no Transform2D (canto superior esquerdo). Cada camada
 * tem `width × height` índices de frame do `tileset` (-1 = vazio). Camadas com
 * `collides` viram colisores (trechos horizontais contínuos juntados num retângulo).
 */
export const Tilemap = defineComponent('Tilemap', {
  tileset: t.asset('image', { doc: 'folha de sprites com frame do tamanho do tile' }),
  tileWidth: t.int({ default: 16, min: 1, unit: 'px' }),
  tileHeight: t.int({ default: 16, min: 1, unit: 'px' }),
  width: t.int({ min: 0, doc: 'colunas' }),
  height: t.int({ min: 0, doc: 'linhas' }),
  layers: t.array(t.object({ name: t.string(), tiles: t.array(t.int({ min: -1 })), collides: t.boolean(), z: t.int() })),
  version: t.int({ min: 0, doc: 'incremente ao mudar tiles em runtime: a física recria os colisores e o render redesenha' }),
});

/** Índice de frame na célula (cx, cy) de uma camada, ou -1. */
export function tileAt(map: typeof Tilemap.Type, layer: string, cx: number, cy: number): number {
  if (cx < 0 || cy < 0 || cx >= map.width || cy >= map.height) return -1;
  return map.layers.find((l) => l.name === layer)?.tiles[cy * map.width + cx] ?? -1;
}

/** Retângulos sólidos (em tiles) das camadas com `collides`: um por trecho horizontal contínuo. */
export function solidRuns(map: typeof Tilemap.Type): Array<{ cx: number; cy: number; length: number }> {
  const solid = map.layers.filter((l) => l.collides);
  for (const l of solid) if (l.tiles.length !== map.width * map.height) throw new Error(`Tilemap layer '${l.name}' has ${l.tiles.length} tiles, expected width × height = ${map.width * map.height}`);
  const at = (cx: number, cy: number) => solid.some((l) => (l.tiles[cy * map.width + cx] ?? -1) >= 0);
  const runs: Array<{ cx: number; cy: number; length: number }> = [];
  for (let cy = 0; cy < map.height; cy++) {
    for (let cx = 0; cx < map.width; cx++) {
      if (!at(cx, cy)) continue;
      const start = cx;
      while (cx + 1 < map.width && at(cx + 1, cy)) cx++;
      runs.push({ cx: start, cy, length: cx - start + 1 });
    }
  }
  return runs;
}

/**
 * Contorno das áreas sólidas do tilemap (como o Composite Collider da Unity, modo Outlines):
 * só as bordas entre sólido e vazio, com trechos retos unidos e vértices compartilhados
 * nos cantos. Em unidades de tile. Cada segmento vai de `a` para `b` com o vazio à direita
 * da direção no referencial do Rapier, como pede a polyline orientada.
 */
export function solidOutline(map: typeof Tilemap.Type): { vertices: Array<{ x: number; y: number }>; segments: Array<[number, number]> } {
  const solid = map.layers.filter((l) => l.collides);
  const at = (cx: number, cy: number) => cx >= 0 && cy >= 0 && cx < map.width && cy < map.height && solid.some((l) => (l.tiles[cy * map.width + cx] ?? -1) >= 0);
  const vertices: Array<{ x: number; y: number }> = [];
  const index = new Map<string, number>();
  const v = (x: number, y: number) => {
    const k = `${x},${y}`;
    if (!index.has(k)) { index.set(k, vertices.length); vertices.push({ x, y }); }
    return index.get(k)!;
  };
  const segments: Array<[number, number]> = [];
  // Horizontais: linha y entre a célula de cima (y-1) e a de baixo (y). Trechos seguidos com o mesmo lado sólido viram um.
  for (let y = 0; y <= map.height; y++) {
    let start = -1;
    let side = 0;
    for (let x = 0; x <= map.width; x++) {
      const s = x < map.width ? (at(x, y) && !at(x, y - 1) ? 1 : at(x, y - 1) && !at(x, y) ? -1 : 0) : 0;
      if (s !== side) {
        if (side === 1) segments.push([v(start, y), v(x, y)]); // sólido embaixo: vai para +x
        if (side === -1) segments.push([v(x, y), v(start, y)]); // sólido em cima: vai para -x
        start = x;
        side = s;
      }
    }
  }
  for (let x = 0; x <= map.width; x++) {
    let start = -1;
    let side = 0;
    for (let y = 0; y <= map.height; y++) {
      const s = y < map.height ? (at(x, y) && !at(x - 1, y) ? 1 : at(x - 1, y) && !at(x, y) ? -1 : 0) : 0;
      if (s !== side) {
        if (side === 1) segments.push([v(x, y), v(x, start)]); // sólido à direita: vai para -y
        if (side === -1) segments.push([v(x, start), v(x, y)]); // sólido à esquerda: vai para +y
        start = y;
        side = s;
      }
    }
  }
  return { vertices, segments };
}

/** Câmera 2D. A primeira entidade com Camera2D é a câmera ativa. */
export const Camera2D = defineComponent('Camera2D', {
  follow: t.entity({ doc: 'entidade seguida (o centro da tela vai até o Transform2D dela)' }),
  zoom: t.number({ default: 1, min: 0.01 }),
  offset: t.vec2(),
  /** Meia-largura e meia-altura (px) da área em que o alvo anda sem a câmera mexer. 0 = segue colado. */
  deadzone: t.vec2(),
  /** Segundos para a câmera percorrer ~63% da distância até o alvo. 0 = instantâneo. */
  smoothing: t.number({ min: 0, unit: 's' }),
  /** Quanto olhar à frente (px) na direção em que o alvo se move (precisa de RigidBody2D no alvo). */
  lookahead: t.vec2(),
  /** Limites do mundo [x, y, largura, altura] em px; largura 0 = sem limite. */
  bounds: t.object({ x: t.number(), y: t.number(), width: t.number({ min: 0 }), height: t.number({ min: 0 }) }),
}, { net: 'local' });

/**
 * Tremer a tela: `emit(CameraShake, { amount: 4, seconds: 0.2 })`. É visual (o
 * renderer anima a partir do evento) e o evento fica no log, então dá para testar.
 */
export const CameraShake = defineEvent<{ amount: number; seconds: number }>('camera.shake');
