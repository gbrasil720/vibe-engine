# Platform Architecture — v0.2

**A POC começa em CLI + runtime + browser preview, não em Electron.** Cada camada é independente da interface; o Agent Runtime recebe ferramentas programáticas para operar a engine e julgar resultados.

```text
Human / Claude Code / Codex / Built-in AI (future)
                      |     |
                    CLI + MCP
                      |
            Agent Runtime / Policies
                      |
       Runtime Controller + Test Harness
          |           |             |
   Project files   World/sim      Preview/Telemetry
     TS/assets      + ECS         browser localhost
        |          /     \
      Git       2D/3D   Headless Game Server
                    \       /
                 Optional Cloud / Social
```

## Módulos e limites de dependência

| Módulo | Função | Não pode depender de |
|---|---|---|
| `core` | ECS, worlds, scene graph, components, lifecycle | DOM, editor, Cloud, renderer |
| `renderer-2d`/`renderer-3d` | adapter Pixi/Babylon proposto | agent, Cloud |
| `physics-2d`/`physics-3d` | adapter Rapier proposto | editor, React |
| `runtime-client` | render/audio/input/client prediction | Studio |
| `runtime-server` | headless authoritative simulation | DOM, GPU |
| `runtime-control` | sessions, commands, inspect/events | LLM específica |
| `test-runner` | controlled input/clock, asserts, trace/replay | Studio |
| `agent-runtime` | plan/code/observe/test/repair/report | UI obrigatória |
| `mcp-server` | tools tipadas e permissão | cloud obrigatório |
| `cli` | create/dev/inspect/run/test/build | Electron |
| `dev-preview` | UI local para visualizar jogo, eventos e testes | poder irrestrito de shell |
| `multiplayer`/`netcode` | rooms, transport adapter, sync/prediction | API pública Colyseus |
| `build-system` | client/server targets + asset pipeline | Studio |
| `cloud-sdk` | auth/saves/social/data/hosting futuro | engine runtime obrigatório |

## Runtime

Core usa fixed-timestep scheduler. Client carrega renderer e input; servidor não carrega renderer. Dois mundos podem compartilhar TypeScript de simulação sem compartilhar dados privados. O código de jogo TS compila em builds distintos com verificações de boundary. Preview comunica-se com dev host por IPC/WS autenticado em loopback. Em headless, a sessão roda com clock virtual e sem GPU. Para screenshot, usar navegador ou worker gráfico separado.

## Infra e organização (proposta)

Monorepo `pnpm`/Turborepo, `apps/dev-preview`, `apps/studio-desktop` **postergado**, `apps/cloud-api` **futuro**; `packages/core`, `scene`, `physics-2d/3d`, `renderer-2d/3d`, `runtime-client/server`, `runtime-control`, `test-runner`, `agent-runtime`, `mcp-server`, `cli`, `multiplayer`, `netcode`, `build-system`, `cloud-sdk`, `game-systems`; `templates/{platformer-2d,arena-3d,network-arena}`.

**ABERTO para ADR:** ECS próprio vs biblioteca, schema de scenes, física determinística, formato dos protocolos, stack exata do renderer, suporte a assets/animation/UI, hospedagem e isolation. Não congelar versões de libs por suposição.
