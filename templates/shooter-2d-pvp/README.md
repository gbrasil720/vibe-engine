# shooter-2d-pvp

Template multiplayer da vibe-engine: arena 2D de plataforma com tiro, até 4 jogadores por sala, com lobby e salas com regras próprias (abates para vencer, tempo de respawn, gravidade). O servidor é autoritativo, o cliente prediz e reconcilia, e o game feel vem do platformer (coyote time, jump buffer, recoil, knockback, shake, hit-stop, partículas e sons).

```sh
pnpm dev     # vibe dev: browser + servidor do jogo; abra em duas abas para jogar contra você mesmo
pnpm test    # 1 servidor + 2 clientes em rede emulada (100 ms de RTT), sem browser
pnpm serve   # só o servidor (produção: vibe serve --host 0.0.0.0)
pnpm build   # dist/client + dist/server/server.mjs (um arquivo, sem node_modules) + Dockerfile; ver dist/DEPLOY.md
```

Controles: A/D ou ←/→ para andar, espaço/W para pular, mouse para mirar, clique ou J para atirar.

Arte: [Pixel Platformer](https://kenney.nl/assets/pixel-platformer), da Kenney, CC0 (`assets/KENNEY-LICENSE.txt`). Sons gerados por código, CC0.
