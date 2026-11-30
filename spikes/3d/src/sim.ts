// Simulação 3D sem DOM: chão, jogador (cápsula) e pilha de caixas que o jogador derruba.
import RAPIER from '@dimforge/rapier3d-deterministic-compat';

export const TICK_RATE = 60;
export type Input = { moveX: number; moveZ: number; jump: boolean };
type Vec3 = { x: number; y: number; z: number };
type Quat = Vec3 & { w: number };
export type Snapshot = { frame: number; player: { p: Vec3; v: Vec3; grounded: boolean }; crates: Array<{ id: string; p: Vec3; q: Quat }> };

export async function createSim() {
  await RAPIER.init();
  const world = new RAPIER.World({ x: 0, y: -20, z: 0 });
  world.timestep = 1 / TICK_RATE;

  world.createCollider(RAPIER.ColliderDesc.cuboid(12, 0.5, 12).setTranslation(0, -0.5, 0));

  const playerBody = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(-6, 1, 0).lockRotations());
  const playerCollider = world.createCollider(RAPIER.ColliderDesc.capsule(0.5, 0.35).setFriction(0.2), playerBody);

  const crates = new Map<string, RAPIER.RigidBody>();
  let n = 0;
  for (let y = 0; y < 4; y++) for (let x = 0; x < 3 - (y % 2); x++) {
    const b = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(2 + x * 1.02 + (y % 2) * 0.5, 0.5 + y * 1.01, 0));
    world.createCollider(RAPIER.ColliderDesc.cuboid(0.5, 0.5, 0.5).setDensity(0.5), b);
    crates.set(`crate-${++n}`, b);
  }

  let frame = 0;
  const grounded = () => {
    const p = playerBody.translation();
    const ray = new RAPIER.Ray({ x: p.x, y: p.y - 0.86, z: p.z }, { x: 0, y: -1, z: 0 });
    return world.castRay(ray, 0.05, true, undefined, undefined, playerCollider) !== null;
  };

  function step(input: Input) {
    const v = playerBody.linvel();
    playerBody.setLinvel({ x: input.moveX * 6, y: input.jump && grounded() ? 8 : v.y, z: input.moveZ * 6 }, true);
    world.step();
    frame++;
  }

  function snapshot(): Snapshot {
    return {
      frame,
      player: { p: playerBody.translation(), v: playerBody.linvel(), grounded: grounded() },
      crates: [...crates].map(([id, b]) => ({ id, p: b.translation(), q: b.rotation() })),
    };
  }
  return { step, snapshot };
}

/** Anda para +x, pula no meio, atravessa a pilha de caixas. */
export function scriptedInput(frame: number): Input {
  return { moveX: frame >= 20 && frame < 200 ? 1 : 0, moveZ: frame >= 120 && frame < 160 ? 0.3 : 0, jump: frame === 60 };
}

export function hashSnapshot(s: Snapshot): string {
  const text = JSON.stringify(s);
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return (h >>> 0).toString(16).padStart(8, '0');
}
