// Simulação 2D sem DOM: roda igual no Node (headless) e no browser.
import RAPIER from '@dimforge/rapier2d-deterministic-compat';

export const TICK_RATE = 60;
const PX = 32; // pixels por metro (render)

export type Input = { move: -1 | 0 | 1; jump: boolean };
export type Snapshot = {
  frame: number;
  player: { x: number; y: number; vx: number; vy: number; grounded: boolean };
  coins: string[];
  score: number;
};

export async function createSim() {
  await RAPIER.init();
  const world = new RAPIER.World({ x: 0, y: 20 }); // y para baixo
  world.timestep = 1 / TICK_RATE;

  const ground = world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(15, 9));
  world.createCollider(RAPIER.ColliderDesc.cuboid(15, 0.5), ground); // x 0..30
  const platform = world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(9, 6));
  world.createCollider(RAPIER.ColliderDesc.cuboid(1.5, 0.25), platform);

  const playerBody = world.createRigidBody(
    RAPIER.RigidBodyDesc.dynamic().setTranslation(2, 7).lockRotations().setCcdEnabled(true),
  );
  const playerCollider = world.createCollider(RAPIER.ColliderDesc.cuboid(0.4, 0.6).setFriction(0), playerBody);

  const coins = new Map<string, RAPIER.Collider>();
  [[5, 8], [9, 5], [13, 8], [16, 8]].forEach(([x, y], i) => {
    const c = world.createCollider(RAPIER.ColliderDesc.ball(0.3).setTranslation(x!, y!).setSensor(true));
    coins.set(`coin-${i + 1}`, c);
  });

  let frame = 0;
  let score = 0;

  const grounded = () => {
    const p = playerBody.translation();
    const ray = new RAPIER.Ray({ x: p.x, y: p.y + 0.61 }, { x: 0, y: 1 });
    return world.castRay(ray, 0.05, true, undefined, undefined, playerCollider) !== null;
  };

  function step(input: Input) {
    const v = playerBody.linvel();
    const vy = input.jump && grounded() ? -10 : v.y;
    playerBody.setLinvel({ x: input.move * 5, y: vy }, true);
    world.step();
    frame++;
    for (const [id, c] of coins) {
      if (world.intersectionPair(c, playerCollider)) {
        world.removeCollider(c, false);
        coins.delete(id);
        score++;
      }
    }
  }

  function snapshot(): Snapshot {
    const p = playerBody.translation();
    const v = playerBody.linvel();
    return { frame, player: { x: p.x, y: p.y, vx: v.x, vy: v.y, grounded: grounded() }, coins: [...coins.keys()], score };
  }

  const coinPositions = () => [...coins].map(([id, c]) => ({ id, ...c.translation() }));
  return { step, snapshot, coinPositions, PX };
}

/** Roteiro fixo de inputs: anda, pula na plataforma, segue até o fim. */
export function scriptedInput(frame: number): Input {
  const jump = frame === 100 || frame === 200;
  const move = frame < 30 ? 0 : frame < 250 ? 1 : 0; // ~18 m para a direita, para antes da borda
  return { move, jump };
}

/** Hash FNV-1a do JSON do snapshot: igual ⇔ estado bit a bit igual. */
export function hashSnapshot(s: Snapshot): string {
  const text = JSON.stringify(s);
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return (h >>> 0).toString(16).padStart(8, '0');
}
