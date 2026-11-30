# Coin Run (exemplo conceitual)

> **Não executável.** `@vibe-engine/engine` ainda não existe. Este diretório mostra como seria um jogo 2D completo feito em vibe-engine, gerado por `npm create vibe-engine@latest -- --template platformer-2d`.

Plataforma 2D: menu principal, opções, correr, pular, pegar 8 moedas, desviar de slimes, chegar à bandeira, pausar e salvar progresso.

## Estrutura

Um arquivo por coisa; o **sufixo diz o que é**. A engine descobre cenas, componentes e saves pelo sufixo, e agentes acham tudo com um glob (`**/*.system.ts`).

```text
coin-run-2d/
├── vibe.config.ts                      # cena inicial, tick, render, física, permissões do agente
├── package.json                        # scripts = atalhos para a CLI `vibe`
├── AGENTS.md / CLAUDE.md               # como agentes trabalham neste jogo
├── .mcp.json                           # registra `vibe mcp` no Claude Code/Cursor
├── src/
│   ├── controls.input.ts               # ações abstratas: move, jump, pause
│   ├── components/                     # dados com schema
│   │   ├── player.component.ts
│   │   ├── coin.component.ts
│   │   ├── patrol.component.ts
│   │   ├── hazard.component.ts
│   │   ├── goal.component.ts
│   │   └── game-state.component.ts
│   ├── events/gameplay.events.ts       # eventos tipados
│   ├── prefabs/                        # funções que montam entidades
│   │   ├── player.prefab.ts
│   │   ├── coin.prefab.ts
│   │   ├── slime.prefab.ts
│   │   └── goal-flag.prefab.ts
│   ├── systems/                        # lógica por tick
│   │   ├── player-controller.system.ts # coyote time, jump buffer, pulo variável
│   │   ├── patrol.system.ts
│   │   ├── contacts.system.ts          # moeda, dano, chegada
│   │   ├── level-rules.system.ts       # vitória/derrota, troca de cena
│   │   ├── autosave.system.ts
│   │   ├── pause-menu.system.ts
│   │   └── menu-actions.system.ts
│   ├── listeners/                      # reações a eventos (som, partícula)
│   │   ├── sound-effects.listener.ts
│   │   └── coin-burst.listener.ts
│   ├── ui/                             # prefabs de interface
│   │   ├── hud.ui.ts
│   │   ├── end-banner.ui.ts
│   │   └── pause-overlay.ui.ts
│   ├── saves/                          # formatos de save versionados
│   │   ├── progress.save.ts            # com migração v1 → v2
│   │   └── settings.save.ts
│   └── scenes/
│       ├── main-menu.scene.ts          # continuar / novo jogo / opções / sair
│       └── level-1.scene.ts
├── assets/                             # binários + .meta.json com ID lógico
└── tests/
    ├── player.test.ts                  # movimento, pulo, coyote, buffer
    ├── level.test.ts                   # moedas, dano, queda, replay, visual
    ├── menu-and-save.test.ts           # botões, teclado, save, migração, save corrompido
    └── fixtures/speedrun.inputs.json   # inputs gravados (F9 no `vibe dev`)
```

### Sufixos

| Sufixo | Contém | Descoberta |
|---|---|---|
| `*.scene.ts` | `defineScene` | automática; id = nome do arquivo |
| `*.component.ts` | `defineComponent` | automática para MCP/inspector |
| `*.events.ts` | `defineEvent` | automática para MCP/trace |
| `*.prefab.ts` | `definePrefab` | por import |
| `*.system.ts` | `defineSystem` | por import (a cena define a ordem) |
| `*.listener.ts` | `defineListener` | por import (`listeners:` da cena) |
| `*.ui.ts` | prefab de UI | por import |
| `*.save.ts` | `defineSave` | automática (`vibe saves list`) |
| `*.input.ts` | `defineInput` | via `vibe.config.ts` |
| `*.room.ts` | `defineRoom` (multiplayer, servidor) | via `vibe.config.ts` |
| `*.test.ts` / `*.net.test.ts` | `gameTest` / `netTest` | `vibe test` |

Pastas por tipo são o padrão do template. Como a descoberta é pelo sufixo, dá para organizar por feature (`src/player/player.prefab.ts`, `src/player/player-controller.system.ts`) sem mudar nada na engine.

## Comandos

```bash
pnpm dev                       # preview em http://localhost:5173 + painel de estado
pnpm test                      # testes headless
pnpm test -- --render          # inclui testes visuais
pnpm run:headless -- --scene level-1 --frames 600 --inputs tests/fixtures/speedrun.inputs.json
pnpm build                     # dist/client estático
```

## Pontos de design que o exemplo mostra

- **Dados × lógica:** componentes não têm métodos; systems não guardam estado.
- **IDs estáveis:** `player`, `coin-3`, `slime-1` aparecem igual no código, nos logs, no MCP e no replay.
- **Determinismo:** passo fixo, `ctx.random` com seed, inputs por tick. É o que permite teste e replay.
- **Observável por padrão:** HUD, eventos e estado são legíveis sem screenshot.
- **UI testável:** botões têm id; testes e agentes clicam por id e navegam por teclado.
- **Save versionado:** schema + migrações; storage muda por ambiente (IndexedDB, memória, Cloud futuro) sem mudar o jogo.
