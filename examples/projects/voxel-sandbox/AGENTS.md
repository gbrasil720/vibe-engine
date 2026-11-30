# Voxel Sandbox — instruções para agentes

Sandbox de blocos em primeira pessoa, multiplayer. Um jogador = servidor local, mesmo código.

## Onde está cada coisa

- `src/shared/`: roda no servidor e no cliente. `src/server/`: só servidor (regras, save). `src/client/`: só visual/local. A build falha se client importar server.
- `src/shared/world/*.ts` e `src/client/meshing/*.ts` (sem sufixo): **lógica pura**. Sem engine. Mude aqui primeiro e cubra com `tests/world-logic.test.ts` (roda em ms).
- `src/shared/resources/voxel-world.resource.ts`: o mundo de blocos. Mude blocos só via `voxels.ops.setBlock` (replicável e predita), nunca `set` direto em system.
- Regra de ouro: cliente manda **input**, servidor **decide**. Gameplay que muda estado oficial vai em `shared/systems` (predito) ou `server/`.
- `src/client/workers/mesher.worker.ts`: malha fora da thread principal. Só visual; nunca altera simulação.

## Regras deste projeto

1. Blocos novos: adicione em `world/block-types.ts` com **id novo**. Nunca reutilize id (quebra saves).
2. Mudou geração de terreno? Mundos salvos mudam de forma (edições ficam em cima do terreno novo). Avise o humano.
3. Rode `vibe test --perf` depois de mexer em `terrain.ts`, `mesher.ts` ou `chunk-streaming.system.ts`.
4. Para checar um bloco específico, use a tool `voxel_get` (query custom do resource).
5. Mudou algo de rede? Rode `vibe test --net` com latência (`world.net.test.ts` já usa 120 ms + perda).

Demais regras: ver `examples/projects/coin-run-2d/AGENTS.md`.
