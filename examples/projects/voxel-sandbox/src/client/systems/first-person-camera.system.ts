/**
 * CONCEITUAL. Só cliente. Converte mouse (`look`, local) em `yaw`/`pitch`,
 * que são os inputs enviados ao servidor, e aponta a câmera.
 * Roda por frame de render (suave), não por tick.
 */
import { defineSystem } from '@vibe-engine/engine';
import { Transform3D } from '@vibe-engine/engine/3d';

const SENSITIVITY = 0.0025;

export const FirstPersonCamera = defineSystem({
  id: 'client.first-person-camera',
  stage: 'update',
  net: 'client',

  update({ input, local }) {
    if (!local.entity || input.pointerFree) return; // menu aberto: mouse solto, câmera parada
    const [lx, ly] = input.vector('look');
    const yaw = input.number('yaw') - lx * SENSITIVITY;
    const pitch = Math.max(-1.55, Math.min(1.55, input.number('pitch') - ly * SENSITIVITY));
    input.set('yaw', yaw);
    input.set('pitch', pitch);
    local.entity.child('camera').write(Transform3D).rotation = { yaw: 0, pitch, roll: 0 };
  },
});
