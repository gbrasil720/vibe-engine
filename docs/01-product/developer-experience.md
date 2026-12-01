# Developer Experience — como é fazer um jogo em vibe-engine

**Status:** PROPOSTO (2026-11-30) para a experiência como um todo; a API do Core (seções 1, 3 e o que os exemplos usam) foi **aceita na RFC-001** (`docs/03-architecture/engine-core.md`). Nada aqui está implementado além de `@vibe-engine/core` (`World` mínimo). Os projetos em `examples/projects/` são a referência concreta.

## 1. Os conceitos em um minuto

Tudo no jogo é **entidade** (um id, como `player` ou `coin-3`) com **componentes** (dados). O comportamento vem de **systems** e **listeners**, que leem e escrevem esses dados.

| Conceito | O que é | Pergunta que responde | Exemplo | Arquivo |
|---|---|---|---|---|
| **Component** | Dados com schema. Sem lógica. | "O que esta coisa **é/tem**?" | `Player { speed, jumpSpeed }`, `Coin { value }` | `player.component.ts` |
| **System** | Função que roda **todo tick** sobre as entidades que têm certos componentes. Sem estado próprio. | "A cada tick, o que **muda**?" | mover quem tem `Player` + `RigidBody2D`; patrulhar quem tem `Patrol` | `patrol.system.ts` |
| **Event** | Mensagem tipada: algo aconteceu neste tick. | "O que **aconteceu**?" | `CoinCollected { coin, value }` | `gameplay.events.ts` |
| **Listener** | Função que roda **quando um evento acontece**. | "**Quando** X acontecer, o que fazer?" | tocar som ao pegar moeda | `sound-effects.listener.ts` |
| **Prefab** | Função que devolve uma lista de componentes. | "Como **monto** esta coisa?" | `slime({ fromX, toX })` = sprite + colisor + `Patrol` + `Hazard` | `slime.prefab.ts` |
| **Scene** | Quais systems/listeners rodam e o que nasce. | "O que tem **neste nível/tela**?" | menu principal, fase 1 | `level-1.scene.ts` |
| **Resource** | Estado global que não é entidade. | "Que dado **único e grande** o jogo inteiro usa?" | mundo de blocos do voxel | `voxel-world.resource.ts` |
| **Save** | Formato persistido, versionado. | "O que **sobrevive** a fechar o jogo?" | progresso, opções, mundo | `progress.save.ts` |

**Component × System, na prática:** o slime não tem um método `walk()`. Ele tem o componente `Patrol` (dados: de onde, até onde, velocidade). O `PatrolSystem` percorre **todas** as entidades com `Patrol` e move cada uma. Se amanhã uma plataforma móvel precisar patrulhar, basta dar `Patrol` a ela: o mesmo system move os dois. Comportamento vem da combinação de componentes, não de herança.

**System × Listener:** system roda sempre (a cada tick); listener roda só quando o evento acontece. A regra "encostou na moeda → soma ponto e emite `CoinCollected`" é um system (`contacts.system.ts`), porque precisa checar contatos todo tick. Som e partícula são listeners de `CoinCollected`, e o system nem sabe que eles existem. Adicionar um efeito novo = criar um arquivo novo, sem tocar na regra.

Listeners **não são callbacks soltos**: rodam dentro do tick, no fim do stage em que o evento foi emitido, em ordem fixa. Por isso replay e testes continuam determinísticos, e `events_since` (MCP) mostra quem ouviu cada evento.

## 2. Criar um projeto

```bash
npm create vibe-engine@latest
# ou: pnpm create vibe-engine | npx create-vibe-engine@latest | bun create vibe-engine
```

```text
◆ vibe-engine · create

◇ Nome do projeto
│ coin-run
◇ Template
│ ● platformer-2d      plataforma 2D com menu, save e testes
│ ○ blank-2d           cena vazia, câmera, input
│ ○ blank-3d           cena vazia 3D, luz, câmera orbital
│ ○ arena-3d           personagem 3D, física, GLB
│ ○ voxel-multiplayer  mundo de blocos multiplayer (o exemplo principal)
◇ Configurar agentes?
│ ● Claude Code  ● Cursor  ○ Codex  (gera AGENTS.md, CLAUDE.md, .mcp.json)
◇ Package manager
│ pnpm
◇ Inicializar Git?
│ sim

✔ Projeto criado em ./coin-run
✔ Dependências instaladas (@vibe-engine/engine 0.1.0)
✔ Primeiro commit: "chore: create coin-run from platformer-2d"
✔ Testes do template: 18 passed (1.4s)

  cd coin-run
  pnpm dev        → preview em http://localhost:5173
  pnpm test       → testes headless
  claude          → abra o Claude Code: o MCP "vibe" já está configurado
```

Flags para CI e agentes (sem perguntas): `npm create vibe-engine@latest coin-run -- --template platformer-2d --agents claude,cursor --pm pnpm --git --yes`.

O template sai **com testes passando**. É o primeiro contrato: o projeto nasce verde.

## 3. Estrutura de um projeto

Um arquivo por coisa; o **sufixo diz o que é**. A engine descobre cenas, componentes, eventos e saves pelo sufixo (sem lista manual), e agentes acham tudo com um glob.

| Sufixo | Contém | Descoberta |
|---|---|---|
| `*.scene.ts` | `defineScene` | automática; id = nome do arquivo |
| `*.component.ts` | `defineComponent` | automática (MCP/inspector) |
| `*.events.ts` | `defineEvent` | automática (MCP/trace) |
| `*.system.ts` | `defineSystem` | por import; a cena define a ordem |
| `*.listener.ts` | `defineListener` | por import; `listeners:` da cena |
| `*.prefab.ts` | `definePrefab` | por import |
| `*.ui.ts` | prefab de UI | por import |
| `*.resource.ts` | `defineResource` | automática (inspector) |
| `*.save.ts` | `defineSave` | automática (`vibe saves list`) |
| `*.worker.ts` | `defineWorker` | via `vibe.config.ts > workers` |
| `*.input.ts` | `defineInput` | via `vibe.config.ts > input` |
| `*.room.ts` / `*.client.ts` | multiplayer: servidor / entrada do cliente | via `vibe.config.ts > multiplayer` |
| `*.material.ts`, `*.shader.ts`, `*.fsm.ts`, `*.data.ts`, `*.theme.ts`, `*.style.ts` | materiais, shaders, máquinas de estado (inclusive de animação), tabelas, temas de UI, estilos de geração de assets (RFC-005) | ver `engine-feature-map.md` |
| `*.test.ts`, `*.net.test.ts` | `gameTest`, `netTest`, `perfTest`, `test` | `vibe test` |
| sem sufixo | TS comum: lógica pura, utilitários | import |

Pastas por tipo (`components/`, `systems/`...) são o padrão dos templates. Como a descoberta é pelo sufixo, organizar por feature (`src/player/player.prefab.ts`) também funciona.

Exemplos completos: `examples/projects/voxel-sandbox` (exemplo principal: 3D, multiplayer, single-player com servidor local, workers, resources, save) e `examples/projects/coin-run-2d` (porta de entrada: 2D, menu, save, pausa, listeners).

Inventário completo de subsistemas e formatos (assets, materiais, shaders, animação, áudio, física, UI, dados, localização...): `docs/03-architecture/engine-feature-map.md`.

## 4. Dia a dia: `vibe dev`

```text
$ pnpm dev

  vibe-engine 0.1.0 · coin-run

  ➜ Game      http://localhost:5173
  ➜ Runtime   ws://127.0.0.1:5174 (token em .vibe/session)
  ➜ Agentes   pnpm exec vibe session …  (MCP opcional: vibe mcp, em .mcp.json)

  ✔ 2 scenes · 6 components · 9 systems · 2 listeners · 2 saves
  ✔ typecheck ok

  12:04:31  reload  src/systems/patrol.system.ts → estado preservado (tick 1834)
  12:05:02  restart src/components/player.component.ts → schema mudou, sessão reiniciada
```

O preview no browser mostra o jogo e, ao lado, painéis **somente leitura**: entidades e componentes, eventos por tick, métricas, testes. Não é editor: para mudar algo, muda-se o código.

- **Hot reload seguro:** mudou um system → recarrega mantendo o estado. Mudou o schema de um componente → reinicia a sessão e **avisa** (nunca corrompe estado em silêncio).
- **F9** grava os inputs da sessão em `tests/fixtures/*.inputs.json`, que viram teste de replay.
- **Pausar/avançar tick** no preview usa o mesmo Runtime Controller que testes e agentes.

## 5. TDD: o jeito natural de trabalhar

Como a simulação é determinística (tick fixo, random com seed, input por tick), **todo comportamento de jogo vira teste rápido e confiável**. O ciclo é o de qualquer software:

1. **Vermelho:** escreva o teste do comportamento que quer.

   ```ts
   gameTest('double jump: second jump in the air', async ({ game }) => {
     await game.start({ scene: 'level-1', seed: 1 });
     await game.step(30);
     await game.input.press('jump');
     await game.step(10);
     await game.input.press('jump'); // no ar
     await game.step(1);
     expect(game.events(PlayerJumped)).toHaveLength(2);
   });
   ```

   ```text
   $ pnpm test player
   ✖ double jump: second jump in the air (12 ms)
     expected PlayerJumped length 2, got 1
     at tick 41: input jump pressed, player not grounded, coyote expired
     trace: .vibe/runs/r_8f2c/trace.json  ·  replay: vibe replay r_8f2c
   ```

2. **Verde:** implemente o mínimo (campo `airJumps` em `player.component.ts`, regra em `player-controller.system.ts`).
3. **Refatore** com a rede de testes por baixo.

Tipos de teste disponíveis:

| Tipo | Para quê | Velocidade |
|---|---|---|
| `test` | lógica pura (`src/world/*.ts`, regras) | ms |
| `gameTest` | gameplay headless: input → ticks → estado/eventos | dezenas de ms |
| `gameTest.render` | visual: screenshot com tolerância (precisa de renderer) | segundos |
| replay (`game.replay(fixture)`) | regressão a partir de partida gravada | rápido |
| `netTest` | servidor + N clientes com latência/perda emuladas | rápido, sem rede real |
| `perfTest` | orçamento de tempo (geração, malha, tick p95) | variável |

**Regra:** valide estado e eventos primeiro; screenshot complementa, não substitui.

## 6. Agentes (Claude Code, Codex, Cursor)

O agente precisa **saber mexer na engine inteira**, não só no projeto. Por isso o contexto vem em três camadas:

1. **`AGENTS.md` do projeto.** Tem o cabeçalho do jogo, o **bloco da engine** e as notas do projeto. O bloco explica o modelo ECS (com a tradução da Unity), os sufixos, os stages e a ordem do tick, o `ctx`, as regras duras da RFC-001, o fluxo TDD e os comandos da CLI. Ele fica entre `<!-- vibe-engine:begin -->` e `<!-- vibe-engine:end -->`, e `vibe agents update` o regenera quando a engine atualiza, sem tocar no resto do arquivo. A fonte canônica é `templates/agents/AGENTS.engine.md`. O CI (`scripts/sync-agent-files.ts`) garante que os exemplos não divergem dela.
2. **Docs completos da engine dentro do pacote.** Ficam em `node_modules/@vibe-engine/engine/docs/` (com `index.md` e um arquivo por subsistema) e saem na mesma versão do código instalado, então o agente não depende da memória do modelo. `vibe docs search` e `vibe docs show` dão acesso a eles.
3. **Arquivos por ferramenta**, todos apontando para o `AGENTS.md`. `CLAUDE.md` contém `@AGENTS.md` (import do Claude Code). Codex e Cursor leem `AGENTS.md` direto. O contrato é a CLI `vibe` (ADR-0009). Para agentes sem shell, o MCP (`vibe mcp`, em `.mcp.json`/`.cursor/mcp.json`) expõe os mesmos comandos.

Os arquivos gerados ficam em inglês, porque o público é global. Exemplos: `examples/projects/*/AGENTS.md`.

Um agente trabalha no mesmo ciclo TDD, pela CLI (`--json` nas chamadas reais):

```text
você › o slime está atravessando a parede no fim da patrulha

agente $ vibe test level                                         → 6/6 passing
agente $ vibe session start --scene level-1 --seed 1 --headless  → session s_31
agente $ vibe session step s_31 600
agente $ vibe session inspect s_31 slime-2 --components Transform2D,Patrol
         → x: 694.2 (toX: 680), direction: 1   ← passou do limite
agente $ vibe session events s_31 --since 540 --filter 'physics.*'
         → nenhum contato com parede: o slime é kinematic, física não o para
agente   escreve teste vermelho em tests/enemy.test.ts: "slime never leaves its patrol range"
agente $ vibe test enemy → ✖ (x = 694.2 at tick 588)
agente   corrige patrol.system.ts: clamp de x e inversão no mesmo tick
agente $ vibe check → ok    vibe test → 7/7 passing (run r_a91e)
agente   "Corrigido. O slime é kinematic e o PatrolSystem só invertia a direção no tick seguinte.
          Teste novo em tests/enemy.test.ts. Evidência: run r_a91e."
```

Os grupos de comandos seguem `docs/03-architecture/agent-runtime.md` (project, code, world, runtime, input, visual, test, multiplayer, build, git), com a forma da CLI definida no ADR-0009. Resources podem declarar **queries custom** do próprio jogo (ex.: `voxel_get` no voxel-sandbox, via `vibe session query`).

Permissões ficam em `vibe.config.ts > agent.capabilities` e valem quando a CLI roda em modo agente (`VIBE_AGENT=1`, #43; detalhes em `engine-core.md` §16). Por padrão, o agente **não** instala pacotes, não publica, não acessa rede externa e não escreve fora do projeto. Comando bloqueado sai com `capability-denied` e o motivo fica em `.vibe/policy.ndjson`; `vibe run`, `vibe test` e `vibe session` têm limite de tempo e CPU (`--timeout`, `--max-cpu`, `agent.limits`).

## 7. Rodar sem tela

```text
$ pnpm vibe run --headless --scene level-1 --frames 600 --inputs tests/fixtures/speedrun.inputs.json --json
{
  "runId": "r_77d1", "scene": "level-1", "seed": 1, "frames": 600, "simTimeMs": 10000,
  "events": { "coin.collected": 6, "player.jumped": 4, "player.hurt": 0 },
  "entities": { "player": { "Transform2D": { "x": 702.5, "y": 232 }, "Player": { "facing": "right" } } },
  "metrics": { "tickMs": { "p50": 0.11, "p95": 0.19 } },
  "artifacts": ".vibe/runs/r_77d1/"
}
```

## 8. Build e deploy

```text
$ pnpm build
✔ typecheck · 18 tests
✔ client  dist/client   412 KB js · 1.1 MB assets · 2 wasm   (manifest: dist/client/game-manifest.json)
✔ checks  nenhum import de src/server no client · nenhuma env secreta no bundle
$ pnpm preview    → serve dist/client em http://localhost:4173
```

`dist/client` é estático: qualquer CDN, GitHub Pages, servidor próprio. Multiplayer gera também `dist/server` (Node, sem DOM) para rodar em VPS/Docker. Game Cloud (futuro) é opcional.

## 9. Referência da CLI (proposta)

| Comando | O que faz |
|---|---|
| `npm create vibe-engine@latest` | cria projeto a partir de template |
| `vibe dev` | preview + hot reload + runtime local + painéis |
| `vibe test [filtro] [--render] [--net] [--perf] [--json]` | testes |
| `vibe run --headless --scene <id> [--frames N] [--inputs f] [--json]` | roda sem tela |
| `vibe replay <runId \| arquivo>` | reabre uma execução gravada (preview ou headless) |
| `vibe session start\|step\|input\|pause\|inspect\|query\|events\|screenshot\|stop` | sessão viva controlada por comandos curtos (ADR-0009) |
| `vibe info [--component X]` | cenas, componentes, schemas, systems do projeto |
| `vibe docs search\|show` | docs da engine na versão instalada |
| `vibe agents update\|check` | regenera/verifica o bloco da engine no `AGENTS.md` |
| `vibe check` | typecheck + validação de cenas/ids/assets |
| `vibe build web \| server` | build |
| `vibe preview` | serve o build local |
| `vibe server` | sobe o servidor multiplayer local |
| `vibe mcp` | os mesmos comandos como tools MCP (stdio), para agentes sem shell |
| `vibe saves list \| show \| reset` | inspecionar saves locais de dev |
| `vibe add <kit>` | (futuro) adiciona game kit: inventário, diálogo... |

## 10. Decisões e onde cada uma é fechada

| Tema | Proposta | Status |
|---|---|---|
| Pacote público, CLI, scaffolder | `@vibe-engine/engine` (subpaths `/2d`, `/3d`, `/ui`, `/net`, `/save`, `/test`, `/audio`, `/workers`, `/math`, `/config`), binário `vibe`, `npm create vibe-engine` | **ACEITO**: ADR-0008 |
| Interface dos agentes | CLI `vibe` com `--json` versionado é o contrato; MCP é gerado do mesmo registro de comandos | **ACEITO**: ADR-0009 |
| Renderer e física | Pixi (2D), Babylon (3D), Rapier deterministic | **ACEITO**: ADR-0006 |
| Licença | MIT OR Apache-2.0 | **ACEITO**: ADR-0007 |
| Convenção de arquivos | sufixos (tabela da seção 3) + descoberta automática | **ACEITO**: RFC-001 (`engine-core.md`); implementar em #57 |
| Component, system, stages | `defineComponent` com schema `t.*`; `defineSystem` com `stage`/`after`/`every` | **ACEITO**: RFC-001 (`engine-core.md`); implementar em #12 |
| Eventos e listeners | `defineEvent`, `defineListener` no fim do stage, ordem fixa | **ACEITO**: RFC-001 (`engine-core.md`); implementar em #54 |
| Resources | `defineResource` com `ops`, `inspect`, `queries` MCP | **ACEITO**: RFC-001 (`engine-core.md`); implementar em #55 |
| Save | `defineSave` com schema, `version` + `migrations`, storage por ambiente, slots | **ACEITO**: RFC-001 (`engine-core.md`); implementar em #56 |
| UI | entidades `Ui*`, ids estáveis, foco/teclado/gamepad, `bind` | **ACEITO**: RFC-001 (`engine-core.md`); implementar em #58 |
| Assets | `assets/` + `.meta.json` com ID lógico | **ACEITO**: RFC-001 (`engine-core.md`); implementar em #15 |
| Workers | `defineWorker` + pool; resultado só visual ou por comando determinístico | P1: decidir quando entrar (Fase 5) |
| Shader custom, rede, compressão de assets | ver `engine-feature-map.md` | **ADR pendente**, antes da fase que usar |

## 11. "Dá para fazer qualquer jogo?"

A arquitetura é de engine genérica (ECS + código + peças de baixo nível), então cobre muitos gêneros: plataforma, top-down, puzzle, roguelike, tower defense, arena 3D, sandbox de blocos, party games multiplayer. O voxel-sandbox mostra o padrão: quando o gênero precisa de algo especial, o jogo escreve em TS puro e a engine dá as peças (malha dinâmica, workers, resources).

Limites reais, que não devemos esconder:

- **Teto gráfico da Web:** WebGL/WebGPU em JS/WASM. 3D estilizado e indie, sim; AAA fotorrealista, não.
- **MMO / milhares de jogadores por sala:** fora do escopo; o modelo é sala com servidor autoritativo.
- **Mobile/console nativos:** depois (Web primeiro; desktop/mobile via empacotamento futuro).
- **Conteúdo visual pesado** (level design com centenas de objetos posicionados à mão) é mais lento só com código; usa-se ferramenta externa (Tiled, LDtk, Blender) até o editor visual existir.
- **Determinismo de física** entre máquinas/browsers não é garantido; ver spike #7.
