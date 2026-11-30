// Browser: mesma simulação de sim.ts, render com Babylon.js + GLB (public/crate.glb).
// ?script → roda o roteiro fixo até o frame 600 e expõe o hash em window.__spike.
import { Engine } from '@babylonjs/core/Engines/engine';
import { Scene } from '@babylonjs/core/scene';
import { ArcRotateCamera } from '@babylonjs/core/Cameras/arcRotateCamera';
import { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight';
import { DirectionalLight } from '@babylonjs/core/Lights/directionalLight';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3, Color4 } from '@babylonjs/core/Maths/math.color';
import { Vector3, Quaternion } from '@babylonjs/core/Maths/math.vector';
import { LoadAssetContainerAsync } from '@babylonjs/core/Loading/sceneLoader';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import '@babylonjs/loaders/glTF/2.0';
import { createSim, scriptedInput, hashSnapshot, TICK_RATE, type Input } from './sim.ts';

const scripted = new URLSearchParams(location.search).has('script');
const sim = await createSim();

const canvas = document.getElementById('c') as HTMLCanvasElement;
const engine = new Engine(canvas, true);
const scene = new Scene(engine);
scene.clearColor = new Color4(0.957, 0.957, 0.949, 1);
const camera = new ArcRotateCamera('cam', -Math.PI / 2.4, Math.PI / 3, 22, new Vector3(3, 0, 0), scene);
camera.attachControl(canvas, true);
new HemisphericLight('sky', new Vector3(0, 1, 0), scene).intensity = 0.6;
new DirectionalLight('sun', new Vector3(-0.4, -1, -0.3), scene).intensity = 0.8;

const groundMat = new StandardMaterial('ground', scene);
groundMat.diffuseColor = new Color3(0.85, 0.85, 0.83);
const ground = MeshBuilder.CreateBox('ground', { width: 24, height: 1, depth: 24 }, scene);
ground.position.y = -0.5;
ground.material = groundMat;

const playerMat = new StandardMaterial('player', scene);
playerMat.diffuseColor = new Color3(0.2, 0.2, 0.2);
const player = MeshBuilder.CreateCapsule('player', { radius: 0.35, height: 1.7 }, scene);
player.material = playerMat;

// GLB carregado do disco; uma instância por caixa.
const container = await LoadAssetContainerAsync('/crate.glb', scene);
container.addAllToScene();
const crateSource = container.meshes.find((m) => m.name === 'crate') as Mesh;
crateSource.setEnabled(false);
const crates = new Map(sim.snapshot().crates.map((c) => [c.id, crateSource.createInstance(c.id)]));
for (const m of crates.values()) m.rotationQuaternion = new Quaternion();

const keys = new Set<string>();
addEventListener('keydown', (e) => keys.add(e.code));
addEventListener('keyup', (e) => keys.delete(e.code));
const keyboardInput = (): Input => ({
  moveX: (keys.has('KeyD') ? 1 : 0) - (keys.has('KeyA') ? 1 : 0),
  moveZ: (keys.has('KeyW') ? 1 : 0) - (keys.has('KeyS') ? 1 : 0),
  jump: keys.has('Space'),
});

const hud = document.getElementById('hud')!;
const DT = 1000 / TICK_RATE;
const STOP = 600;
let acc = 0;
let frame = 0;

engine.runRenderLoop(() => {
  acc += engine.getDeltaTime();
  while (acc >= DT && !(scripted && frame >= STOP)) {
    sim.step(scripted ? scriptedInput(frame) : keyboardInput());
    frame++;
    acc -= DT;
  }
  const s = sim.snapshot();
  player.position.set(s.player.p.x, s.player.p.y, s.player.p.z);
  for (const c of s.crates) {
    const m = crates.get(c.id)!;
    m.position.set(c.p.x, c.p.y, c.p.z);
    m.rotationQuaternion!.set(c.q.x, c.q.y, c.q.z, c.q.w);
  }
  hud.textContent = `frame ${s.frame}  grounded ${s.player.grounded}  meshes ${scene.meshes.length}`;
  if (scripted && frame >= STOP && !(window as any).__spike) {
    (window as any).__spike = { hash: hashSnapshot(s), glbMeshes: container.meshes.map((m) => m.name) };
  }
  scene.render();
});
