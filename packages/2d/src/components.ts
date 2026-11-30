/** Componentes 2D (RFC-001; feature map §3 e §8). Unidades: pixels, segundos, radianos; y cresce para baixo. */
import { defineComponent, defineEvent, t, type EntityRef, type ComponentDef, type World } from '@vibe-engine/core';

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
  animation: t.string({ doc: 'nome da animação no .meta.json do sprite (#60)' }),
});

/** Câmera 2D. A primeira entidade com Camera2D é a câmera ativa. */
export const Camera2D = defineComponent('Camera2D', {
  follow: t.entity({ doc: 'entidade seguida (o centro da tela vai até o Transform2D dela)' }),
  zoom: t.number({ default: 1, min: 0.01 }),
  offset: t.vec2(),
  /** Limites do mundo [x, y, largura, altura] em px; largura 0 = sem limite. */
  bounds: t.object({ x: t.number(), y: t.number(), width: t.number({ min: 0 }), height: t.number({ min: 0 }) }),
});
