# Voxel Sandbox (exemplo principal)

> **Não executável como jogo.** `@vibe-engine/engine` ainda não existe. A lógica pura (`src/shared/world/*.ts` e `src/client/meshing/*.ts`: chunk, malha, raycast, colisão, inventário) é TS comum e foi verificada com testes reais. O resto é desenho de API.

Mundo de blocos infinito em primeira pessoa, **multiplayer**: terreno procedural por seed, quebrar e colocar blocos, hotbar, vários mundos salvos, menu, lista de jogadores, overlay de debug. **Um jogador é o mesmo código**: o jogo sobe o servidor localmente, dentro do próprio browser.

Para um exemplo mais simples (2D, sem rede), veja `../coin-run-2d`.

## Estrutura

```text
voxel-sandbox/
├── vibe.config.ts                        # 3d, tickRate 20, physics: none, multiplayer, workers
├── src/
│   ├── shared/                           # roda no servidor E no cliente
│   │   ├── controls.input.ts             # ações que o servidor aceita (look é local)
│   │   ├── world/                        # lógica pura, sem engine, testável em ms
│   │   │   ├── block-types.ts            # tabela de blocos (id estável)
│   │   │   ├── chunk.ts                  # 16³ em Uint8Array, coordenadas
│   │   │   ├── terrain.ts                # ruído com seed → chunk
│   │   │   ├── raycast.ts                # DDA em grade (mirar bloco)
│   │   │   ├── voxel-collision.ts        # AABB × grade
│   │   │   └── inventory-rules.ts        # pilhas de 64
│   │   ├── resources/voxel-world.resource.ts  # mundo: ops replicáveis, predição, interesse por raio
│   │   ├── components/
│   │   │   ├── player.component.ts       # campos net: server | predicted
│   │   │   ├── inventory.component.ts    # visível só para o dono
│   │   │   └── mining.component.ts
│   │   ├── events/world.events.ts
│   │   ├── prefabs/player.prefab.ts      # criado pelo servidor, replicado
│   │   ├── systems/
│   │   │   ├── player-movement.system.ts      # predito: servidor oficial, cliente prevê
│   │   │   └── block-interaction.system.ts    # predito: servidor faz o raycast com o input
│   │   └── scenes/world.scene.ts         # céu e luz
│   ├── server/                           # nunca vai para o browser (exceto o servidor local)
│   │   ├── world.room.ts                 # cria/carrega mundo, join/leave, validação, listagem
│   │   ├── saves/world.save.ts           # seed + edições + jogadores, migração v1 → v2
│   │   └── systems/autosave.system.ts
│   └── client/                           # visual e local, nunca decide estado
│       ├── world.client.ts               # entrada: câmera, UI
│       ├── meshing/                      # lógica pura de malha
│       │   ├── mesher.ts
│       │   └── border.ts
│       ├── workers/mesher.worker.ts      # malha em outra thread
│       ├── components/chunk-mesh.component.ts
│       ├── systems/
│       │   ├── first-person-camera.system.ts  # mouse → inputs yaw/pitch
│       │   ├── chunk-streaming.system.ts      # gera terreno local + aplica edições recebidas
│       │   ├── in-game-menu.system.ts
│       │   ├── player-list.system.ts
│       │   └── world-menu.system.ts
│       ├── ui/
│       │   ├── crosshair.ui.ts
│       │   ├── hotbar.ui.ts
│       │   ├── player-list.ui.ts
│       │   ├── debug-overlay.ui.ts
│       │   └── pause-overlay.ui.ts
│       └── scenes/main-menu.scene.ts     # um jogador / multiplayer / criar mundo
└── tests/
    ├── world-logic.test.ts               # unitários da lógica pura
    ├── gameplay.test.ts                  # cair, quebrar, colocar, salvar/recarregar, query MCP
    ├── world.net.test.ts                 # 2 clientes, predição, trapaça, conflito, late join, protocolo
    ├── performance.test.ts               # orçamentos de geração, malha e tick
    └── fixtures/walk-30s.inputs.json
```

## Como o multiplayer funciona aqui

1. **Cliente manda input, não ações.** Não existe mensagem "coloque bloco em x,y,z". O cliente manda `place` + `yaw`/`pitch`; o servidor roda o **mesmo** `block-interaction.system.ts` e decide. Não dá para editar bloco fora de alcance nem sem o item.
2. **Predição:** o cliente roda os systems `net: 'predicted'` para o próprio jogador. O bloco some na hora. Se o servidor discordar, a engine desfaz (`undo` da op) e aplica o oficial.
3. **Só edições passam pela rede.** Todo cliente gera o terreno sozinho a partir do seed. Ao entrar, recebe seed + edições perto dele; depois, só `setBlock` dentro do raio de interesse.
4. **Um jogador = servidor local.** `net.host({ local: true })` roda a room num worker do browser. Mesmo código, mesmos testes.
5. **Save é do servidor.** Cliente nunca escreve no save. Cada jogador tem registro próprio (posição, inventário).

## O que a engine dá vs o que o jogo escreve

| A engine dá | O jogo escreve (não é engine) |
|---|---|
| Loop com tick fixo, ECS, cenas, input, UI, save, workers | Formato do chunk e tabela de blocos |
| Rooms, predição/reconciliação, replicação, interesse, servidor local | Quais ops são preditas e o raio de interesse |
| `Mesh.setBuffers` (malha dinâmica), texturas/atlas, câmera, luz, névoa | Gerador de malha de voxels |
| Resources com ops replicáveis e inspecionáveis | Streaming de chunks e orçamento por frame |
| Ruído e hash com seed (`engine/math`) | Terreno, árvores |
| Métricas, testes de rede/perf, MCP com queries custom | Raycast em grade, colisão AABB, inventário |

### Limites conhecidos (não esconder)

- Render distance alto (≥ 16 chunks) em browser fraco depende de greedy meshing, LOD e talvez WebGPU. Não medido.
- Iluminação por bloco (luz em cavernas) não está no exemplo.
- Servidor com muitos jogadores (> 16) e mundo enorme pede particionar simulação e persistência; fora do MVP.
