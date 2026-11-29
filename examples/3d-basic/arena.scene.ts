/** CONCEITUAL: @studio/engine ainda não existe. Exemplo de DX. */
import { scene, entity, c } from '@studio/engine';
export default scene({
  id: 'arena', dimension: '3d',
  entities: [
    entity('floor', [
      c.transform3D({ position: [0, -0.5, 0] }),
      c.mesh({ primitive: 'box', size: [24, 1, 24] }),
      c.collider3D({ shape: 'box', size: [24, 1, 24] }),
    ]),
    entity('player', [
      c.transform3D({ position: [0, 2, 0] }),
      c.mesh({ asset: 'assets/player.glb' }),
      c.characterController3D({ speed: 6, jump: 7 }),
      c.input({ actionMap: 'player' }),
    ]),
    entity('camera', [
      c.transform3D({ position: [0, 4, -9] }),
      c.camera3D({ fov: 65, target: 'player' }),
    ]),
    entity('light', [c.directionalLight({ intensity: 1.5 })]),
  ],
});
