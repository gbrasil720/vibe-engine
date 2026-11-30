# arena-3d

Template 3D da vibe-engine: arena de blocos desenhada como mapa em texto (camadas), player cápsula com WASD + pulo (aceleração, coyote time, jump buffer), câmera que segue, luz com sombras, moedas, vidas e HUD.

```sh
pnpm dev                                  # browser (Babylon.js)
pnpm test                                 # testes headless (Rapier 3D, sem canvas)
pnpm vibe map show arena                  # o mapa com coordenadas
pnpm vibe run --headless --frames 600     # roda sem tela; --json para agentes
```

Personagem animado (GLB com clipes, `Model` + `Animator`) entra com a #81.
