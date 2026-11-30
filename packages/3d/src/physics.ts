/**
 * Física 3D com Rapier, build deterministic (ADR-0006). Mesmo contrato do 2D:
 * o jogo escreve em RigidBody3D/Transform3D e lê eventos de contato.
 */
import RAPIER from '@dimforge/rapier3d-deterministic-compat';
import type { PhysicsStep, World } from '@vibe-engine/core';
import { BlockGrid, Collider3D, CollisionEnter, CollisionExit, Grounded3D, RigidBody3D, Transform3D, TriggerEnter, TriggerExit, blockRuns } from './components.ts';

export interface Physics3DOptions {
  /** m/s². Padrão: 9,81 para baixo (y para cima). */
  gravity?: { x: number; y: number; z: number };
}

interface Tracked { body: RAPIER.RigidBody; collider: RAPIER.Collider; key: string; written: { p: { x: number; y: number; z: number }; r: { x: number; y: number; z: number; w: number } } }

let ready: Promise<void> | null = null;

export async function createPhysics3D(opts: Physics3DOptions = {}): Promise<PhysicsStep> {
  await (ready ??= RAPIER.init());
  const rapier = new RAPIER.World(opts.gravity ?? { x: 0, y: -9.81, z: 0 });
  const events = new RAPIER.EventQueue(true);
  const tracked = new Map<string, Tracked>();
  const grids = new Map<string, { body: RAPIER.RigidBody; key: string }>();
  const owner = new Map<number, string>();

  const remove = (id: string) => {
    const t = tracked.get(id);
    if (!t) return;
    owner.delete(t.collider.handle);
    rapier.removeRigidBody(t.body);
    tracked.delete(id);
  };
  const removeGrid = (id: string) => {
    const g = grids.get(id);
    if (!g) return;
    for (let i = 0; i < g.body.numColliders(); i++) owner.delete(g.body.collider(i).handle);
    rapier.removeRigidBody(g.body);
    grids.delete(id);
  };
  const keyOf = (col: typeof Collider3D.Type, rb: typeof RigidBody3D.Type | null) => JSON.stringify([col, rb?.type ?? 'fixed', rb?.gravityScale, rb?.lockRotation, rb?.ccd]);

  const create = (world: World, id: string) => {
    const e = world.entity(id);
    const tr = e.read(Transform3D);
    const rb = e.has(RigidBody3D) ? e.read(RigidBody3D) : null;
    const col = e.read(Collider3D);
    const type = rb?.type ?? 'fixed';
    const desc = type === 'dynamic' ? RAPIER.RigidBodyDesc.dynamic() : type === 'kinematic' ? RAPIER.RigidBodyDesc.kinematicVelocityBased() : RAPIER.RigidBodyDesc.fixed();
    desc.setTranslation(tr.position.x, tr.position.y, tr.position.z).setRotation(tr.rotation);
    if (rb) {
      desc.setGravityScale(rb.gravityScale).setCcdEnabled(rb.ccd);
      if (rb.lockRotation) desc.lockRotations();
    }
    const body = rapier.createRigidBody(desc);
    const shape = col.shape === 'sphere' ? RAPIER.ColliderDesc.ball(col.radius)
      : col.shape === 'capsule' ? RAPIER.ColliderDesc.capsule(Math.max(0, col.height / 2 - col.radius), col.radius)
      : RAPIER.ColliderDesc.cuboid(col.size.x / 2, col.size.y / 2, col.size.z / 2);
    shape.setTranslation(col.offset.x, col.offset.y, col.offset.z).setSensor(col.trigger).setFriction(col.friction)
      .setFrictionCombineRule(RAPIER.CoefficientCombineRule.Min).setRestitution(col.restitution).setDensity(col.density)
      .setActiveEvents(RAPIER.ActiveEvents.COLLISION_EVENTS)
      .setActiveCollisionTypes(RAPIER.ActiveCollisionTypes.DEFAULT | RAPIER.ActiveCollisionTypes.KINEMATIC_FIXED | RAPIER.ActiveCollisionTypes.KINEMATIC_KINEMATIC);
    const collider = rapier.createCollider(shape, body);
    owner.set(collider.handle, id);
    tracked.set(id, { body, collider, key: keyOf(col, rb), written: { p: { ...tr.position }, r: { ...tr.rotation } } });
  };

  const bottom = (col: typeof Collider3D.Type) => col.offset.y + (col.shape === 'sphere' ? col.radius : col.shape === 'capsule' ? col.height / 2 : col.size.y / 2);

  return {
    id: 'physics-3d',
    step({ world, dt, emit }) {
      rapier.timestep = dt;
      const alive = new Set<string>();
      for (const e of world.query(Transform3D, Collider3D)) {
        alive.add(e.id);
        const rb = e.has(RigidBody3D) ? e.read(RigidBody3D) : null;
        const t = tracked.get(e.id);
        if (t && t.key !== keyOf(e.read(Collider3D), rb)) remove(e.id);
        if (!tracked.has(e.id)) create(world, e.id);
        const tt = tracked.get(e.id)!;
        const tr = e.read(Transform3D);
        const moved = ['x', 'y', 'z'].some((k) => tr.position[k as 'x'] !== tt.written.p[k as 'x']) || ['x', 'y', 'z', 'w'].some((k) => tr.rotation[k as 'x'] !== tt.written.r[k as 'x']);
        if (moved) {
          tt.body.setTranslation(tr.position, true);
          tt.body.setRotation(tr.rotation, true);
          tt.written = { p: { ...tr.position }, r: { ...tr.rotation } };
        }
        if (rb && rb.type !== 'fixed') {
          tt.body.setLinvel(rb.velocity, true);
          tt.body.setAngvel(rb.angularVelocity, true);
        }
      }
      for (const id of [...tracked.keys()]) if (!alive.has(id)) remove(id);

      const gridsAlive = new Set<string>();
      for (const e of world.query(Transform3D, BlockGrid)) {
        gridsAlive.add(e.id);
        alive.add(e.id);
        const g = e.read(BlockGrid);
        const p = e.read(Transform3D).position;
        const key = JSON.stringify([g.version, g.width, g.depth, g.height, g.cellSize, p, g.palette.map((x) => x.collides)]);
        if (grids.get(e.id)?.key === key) continue;
        removeGrid(e.id);
        const body = rapier.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(p.x, p.y, p.z));
        const s = g.cellSize;
        for (const run of blockRuns(g)) {
          const hx = (run.length * s) / 2;
          const desc = RAPIER.ColliderDesc.cuboid(hx, s / 2, s / 2).setTranslation(run.x * s + hx, run.y * s + s / 2, run.z * s + s / 2)
            .setFriction(0.5).setFrictionCombineRule(RAPIER.CoefficientCombineRule.Min).setActiveEvents(RAPIER.ActiveEvents.COLLISION_EVENTS);
          owner.set(rapier.createCollider(desc, body).handle, e.id);
        }
        grids.set(e.id, { body, key });
      }
      for (const id of [...grids.keys()]) if (!gridsAlive.has(id)) removeGrid(id);

      rapier.step(events);

      const order = new Map([...alive].map((id, i) => [id, i]));
      const contacts: Array<{ started: boolean; a: string; b: string; sensor: boolean; ca: RAPIER.Collider; cb: RAPIER.Collider }> = [];
      events.drainCollisionEvents((h1, h2, started) => {
        let a = owner.get(h1);
        let b = owner.get(h2);
        if (a === undefined || b === undefined) return;
        let ca = rapier.getCollider(h1);
        let cb = rapier.getCollider(h2);
        if ((order.get(a) ?? 0) > (order.get(b) ?? 0)) [a, b, ca, cb] = [b, a, cb, ca];
        contacts.push({ started, a, b, sensor: ca.isSensor() || cb.isSensor(), ca, cb });
      });
      contacts.sort((x, y) => (order.get(x.a)! - order.get(y.a)!) || (order.get(x.b)! - order.get(y.b)!) || Number(y.started) - Number(x.started));
      for (const c of contacts) {
        if (c.sensor) emit(c.started ? TriggerEnter : TriggerExit, { a: c.a, b: c.b });
        else if (!c.started) emit(CollisionExit, { a: c.a, b: c.b });
        else {
          let normal = { x: 0, y: 0, z: 0 };
          rapier.contactPair(c.ca, c.cb, (manifold, flipped) => {
            const n = manifold.normal();
            normal = flipped ? { x: -n.x, y: -n.y, z: -n.z } : { x: n.x, y: n.y, z: n.z };
          });
          emit(CollisionEnter, { a: c.a, b: c.b, normal });
        }
      }

      for (const e of world.query(Transform3D, Collider3D, RigidBody3D)) {
        const t = tracked.get(e.id)!;
        const rb = e.write(RigidBody3D);
        if (rb.type === 'fixed') continue;
        const p = t.body.translation();
        const r = t.body.rotation();
        const tr = e.write(Transform3D);
        tr.position = { x: p.x, y: p.y, z: p.z };
        tr.rotation = { x: r.x, y: r.y, z: r.z, w: r.w };
        t.written = { p: { ...tr.position }, r: { ...tr.rotation } };
        const v = t.body.linvel();
        const w = t.body.angvel();
        rb.velocity = { x: v.x, y: v.y, z: v.z };
        rb.angularVelocity = { x: w.x, y: w.y, z: w.z };
        if (rb.type !== 'dynamic') continue;
        const ray = new RAPIER.Ray({ x: p.x, y: p.y - bottom(e.read(Collider3D)) + 0.01, z: p.z }, { x: 0, y: -1, z: 0 });
        const hit = rapier.castRay(ray, 0.06, true, undefined, undefined, t.collider, undefined, (c) => !c.isSensor());
        const grounded = hit !== null && v.y <= 0.01;
        if (grounded && !e.has(Grounded3D)) e.add(Grounded3D());
        if (!grounded && e.has(Grounded3D)) e.remove(Grounded3D);
      }
    },
  };
}
