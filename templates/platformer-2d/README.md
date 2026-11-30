# platformer-2d

Template 2D da vibe-engine, e o projeto que o `create` (#26) vai copiar. Duas fases: andar, pular, atirar para onde o mouse aponta, pegar moedas, pisar ou atirar nos inimigos, desviar de espinhos e buracos, chegar na bandeira. Três vidas, que seguem para a fase 2 junto com as moedas.

```sh
pnpm dev                                  # abre no browser (← → andar, espaço pular)
pnpm test                                 # testes headless de cada regra: estado e eventos, sem tela
pnpm vibe info                            # cenas, componentes, eventos e input que a descoberta achou
pnpm vibe run --headless --frames 600     # roda sem tela; --json para agentes
```

- O jogo fica em `src/`, por sufixo (`*.scene.ts`, `*.component.ts`, `*.system.ts`, `*.events.ts`, `*.input.ts`). Cada fase é um mapa ASCII em `src/scenes/` (legenda em `src/level/build.ts`).
- `main.ts` só liga o jogo ao browser e desenha a HUD.
- Arte: [Pixel Platformer](https://kenney.nl/assets/pixel-platformer), da Kenney, CC0 (`assets/KENNEY-LICENSE.txt`). Sons e música: gerados por código (`scripts/gen-platformer-audio.ts` no repo da engine), CC0.

O movimento já tem game feel (aceleração, coyote time, jump buffer, pulo variável, queda pesada), com os valores em `Player`. Vai crescer com a engine: spritesheet animado e tilemap (#60), UI do jogo (#58), partículas (#83), saves (#56). Impactos já têm shake, hit-stop, squash & stretch, recoil da arma e knockback; a câmera tem deadzone, suavização e lookahead.
