# platformer-2d

Template 2D da vibe-engine, e o projeto que o `create` (#26) vai copiar. Duas fases: andar, pular, pegar moedas, pisar nos inimigos, desviar de espinhos e buracos, chegar na bandeira. Três vidas, que seguem para a fase 2 junto com as moedas.

```sh
pnpm dev                                  # abre no browser (← → andar, espaço pular)
pnpm test                                 # testes headless de cada regra: estado e eventos, sem tela
pnpm vibe info                            # cenas, componentes, eventos e input que a descoberta achou
pnpm vibe run --headless --frames 600     # roda sem tela; --json para agentes
```

- O jogo fica em `src/`, por sufixo (`*.scene.ts`, `*.component.ts`, `*.system.ts`, `*.events.ts`, `*.input.ts`). Cada fase é um mapa ASCII em `src/scenes/` (legenda em `src/level/build.ts`).
- `main.ts` só liga o jogo ao browser e desenha a HUD.
- Arte: [Pixel Platformer](https://kenney.nl/assets/pixel-platformer), da Kenney, CC0 (`assets/KENNEY-LICENSE.txt`).

Ainda simples de propósito, e vai crescer com a engine: spritesheet animado e tilemap (#60), UI do jogo (#58), áudio (#59), partículas (#83), saves (#56).
