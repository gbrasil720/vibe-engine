/** CONCEITUAL: @studio/engine ainda não existe. Exemplo de DX. */
import { scene, entity, c } from '@studio/engine';
export default scene({
  id: 'platformer-level-1', dimension: '2d',
  entities: [
    entity('player', [
      c.transform2D({ x: 32, y: 20 }),
      c.sprite({ asset: 'assets/player.png' }),
      c.rigidbody2D({ gravityScale: 1 }),
      c.collider2D({ shape: 'box', width: 16, height: 24 }),
      c.characterController2D({ speed: 180, jumpSpeed: 420 }),
      c.input({ actionMap: 'platformer' }),
    ]),
    entity('ground', [
      c.transform2D({ x: 0, y: 150 }),
      c.collider2D({ shape: 'box', width: 480, height: 32 }),
    ]),
    entity('camera', [c.camera2D({ follow: 'player', zoom: 1 })]),
  ],
});
