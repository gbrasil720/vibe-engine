/**
 * CONCEITUAL. Dados do jogador. Física própria (não usa RigidBody).
 *
 * `net` diz quem escreve cada campo:
 * - 'server': só o servidor; clientes recebem.
 * - 'predicted': o cliente dono simula na hora e o servidor corrige.
 */
import { defineComponent, t } from '@vibe-engine/engine';

export const Player = defineComponent('Player', {
  ownerId: t.string({ net: 'server' }),
  name: t.string({ net: 'server', maxLength: 16 }),
  walkSpeed: t.number({ default: 4.3, unit: 'blocos/s', net: 'server' }),
  jumpSpeed: t.number({ default: 8.5, net: 'server' }),
  velocity: t.vec3({ net: 'predicted' }),
  onGround: t.boolean({ default: false, net: 'predicted' }),
  size: t.vec3({ default: { x: 0.6, y: 1.8, z: 0.6 }, net: 'server' }),
  eyeHeight: t.number({ default: 1.62, net: 'server' }),
  yaw: t.number({ default: 0, net: 'predicted' }),
  pitch: t.number({ default: 0, min: -1.55, max: 1.55, net: 'predicted' }),
  reach: t.number({ default: 5, unit: 'blocos', net: 'server' }),
});
