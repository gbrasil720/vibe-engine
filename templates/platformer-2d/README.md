# platformer-2d

Template 2D da vibe-engine: player com sprite, câmera que segue, gravidade, colisão, pulo só no chão e moedas. É o projeto que o `create` (#26) vai copiar.

```sh
pnpm dev                                  # abre no browser (← → andar, espaço pular)
pnpm test                                 # smoke test headless: estado e eventos, sem tela
pnpm vibe info                            # cenas, componentes, input que a descoberta achou
pnpm vibe run --headless --frames 600     # roda sem tela; --json para agentes
```

O jogo fica em `src/`, por sufixo (`*.scene.ts`, `*.component.ts`, `*.system.ts`, `*.prefab.ts`, `*.input.ts`). `main.ts` só liga o jogo ao browser.
