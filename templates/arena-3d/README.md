# arena-3d

Template 3D da vibe-engine: arena de blocos desenhada como mapa em texto (camadas), personagem animado (Kenney Blocky Characters, CC0) com WASD + pulo (aceleração, coyote time, jump buffer), câmera que segue, luz com sombras, moedas, vidas e HUD.

```sh
pnpm dev                                  # vibe dev: browser (Babylon.js)
pnpm build                                # vibe build: site estático em dist/
pnpm test                                 # testes headless (Rapier 3D, sem canvas)
pnpm vibe map show arena                  # o mapa com coordenadas
pnpm vibe run --headless --frames 600     # roda sem tela; --json para agentes
```

O personagem é `assets/models/character.glb` (textura embutida no GLB, licença ao lado): a física é a cápsula `player`; o corpo visível é `player-model` (`Model` + `Animator`), que o `player.controller` posiciona, gira e troca de clipe (`idle`, `walk`, `sprint`).
