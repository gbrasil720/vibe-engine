---
title: "Studio Engine — Master Handoff"
subtitle: "Visão de produto, design, arquitetura e plano de desenvolvimento"
version: "0.2 — code-first / agent-native"
date: "2026-11-29"
status: "Documento de contexto e propostas; não é uma especificação integralmente aprovada"
language: "pt-BR"
---

# STUDIO ENGINE — MASTER HANDOFF

**Contexto integral para continuidade do planejamento e desenvolvimento no Claude / Claude Code**  
**Data da atualização:** 29 de novembro de 2026 (versão 0.2; versão inicial em 11/11/2026)  
**Nome “Studio”:** placeholder visual e operacional; nome final da engine **não definido**.  
**Estado do projeto:** planejamento/documentação + protótipos conceituais. **Nenhum código da engine foi implementado ou validado nesta conversa.**

> **Como usar este documento:** leia a visão e a matriz de decisões antes de escrever código. Os exemplos TypeScript são **APIs conceituais propostas**, não pacotes existentes. Não confunda uma intenção de produto com uma funcionalidade implementada, nem propostas tecnológicas com decisões já homologadas.

## Sumário executivo — direção atual (29/11/2026)

**DECISÃO MAIS RECENTE, SOBREPÕE PLANEJAMENTOS ANTIGOS:** construir uma **game engine open source, TypeScript-first, 100% code-first, agent-native e headless-first**. O centro da experiência é o **Agent Runtime**, capaz de criar, executar, observar, testar, depurar, corrigir e compilar jogos 2D/3D/multiplayer usando arquivos locais e ferramentas programáticas. **Não priorizar o editor visual da Unity no MVP.**

O produto combina: Engine Core + runtimes 2D/3D; arquivos e cenas declarativas por código; CLI + MCP; execução e preview do jogo; observabilidade estruturada; playtesting automatizado; build Web e servidor headless; netcode autoritativo e multiplayer; sistemas prontos; Game Cloud/Social opcionais; Git/GitHub; posteriormente Studio desktop com edição visual completa.

**A interface agora serve principalmente para observar e executar:** IDE minimalista com Explorer, código/chat, Preview/Game View, Console, Network Debugger, profiler e visualizações de entidades **somente leitura no início**. O app desktop continua na visão final, mas **a POC pode funcionar apenas com CLI + browser preview localhost**. O motor de execução não depende de Electron, React, Inspector ou ações manuais.

**Princípios inegociáveis da nova fase:** `No Editor Dependency`, `Code Is Source of Truth`, `Agent Observability`, `Tool-driven Testing`, `Git-native`, `2D/3D-capable`, `Server-authoritative Multiplayer`, `Cloud-optional`, `Build Without GUI`, `Human Review & Permissions`. As APIs exemplificadas ao longo do documento são **propostas, não bibliotecas implementadas**.

**Preservar o que já foi decidido:** engine TypeScript; 2D e 3D desde o design; backend pronto e multiplayer completo como diferencial de médio prazo; app desktop no roadmap; design monocromático, simples e espaçado; referência visual explicitamente aprovada em `assets/`; Git/GitHub; builds web; separação client/server; open source com Cloud opcional. O usuário aprovou expressamente a mudança de prioridade para Agent Runtime e recursos necessários à IA criar jogos reais, inclusive 3D e multiplayer.

**Regra para continuidade no Claude:** leia os RFCs e planos atualizados em `docs/`, especialmente `docs/03-architecture/agent-runtime.md`, `docs/03-architecture/engine-core.md`, `docs/03-architecture/build-distribution.md` e `docs/04-engineering/development-plan.md`. As seções históricas deste master foram preservadas para contexto; prevalecem as decisões acima e os RFCs novos onde houver diferenças.

---

# PARTE I — ORIGEM, VISÃO E DECISÕES

## 1. Origem da ideia e motivação

A ideia surgiu ao observar comunidades de game development usando principalmente Unity e GameMaker e aparentemente ainda pouco “vibe coding”. O fundador reúne experiência em jogos, desenvolvimento TypeScript/full stack, IA/agentes, automação, desktop e SaaS. Ele viu espaço para uma engine voltada ao novo modo de desenvolver com IA, sem abrir mão de editor visual e flexibilidade técnica.

A proposta foi evoluindo nesta sequência:

1. Engine em TypeScript, open source, simples como GameMaker e versátil como Unity, com MCP e IA nativa.
2. Priorizar a visão de **“Unity simplificada”**, não uma ferramenta no-code exclusivamente para iniciantes.
3. Criar **componentes e sistemas de jogo prontos** (personagens, inventário, quests, diálogos, combate etc.).
4. Adicionar **backend especializado em jogos**, opcional e profundamente integrado (auth, banco, saves, leaderboard etc.).
5. Tratar **multiplayer como infraestrutura completa**, incluindo servidores, sincronização, prediction, reconciliation, matchmaking e depuração.
6. Incluir **camada social** (amigos, presença, chat, parties e convites), independente da partida.
7. Definir arquitetura **compatível com 2D e 3D**, mesmo se começar por casos simples.
8. Detalhar **builds separados de cliente/servidor**, exportação e deploy.
9. Escolher experiência de desktop **IDE-first com janelas e abas contextuais**.
10. Incorporar **Git/GitHub** como fundação do versionamento, inclusive para agentes.
11. Ajustar o visual para um design **minimalista, monocromático, espaçado e sem ornamentos**.
12. Preparar documentação detalhada para continuidade no Claude.
13. **Nova decisão de 29/11:** tornar a engine **100% code-first/headless-first**, substituir foco inicial em editor visual por preview + console + playtesting, e priorizar Agent Runtime completo com controle de execução e observabilidade.

## 2. Manifesto / Product Vision — atualizado

**Definição:** engine de jogos open source em TypeScript, AI-native por projeto, capaz de criar **jogos reais** 2D/3D/multiplayer programaticamente, com infraestrutura pronta quando desejada e uma interface moderna para visualização e debugging.

**Promessa:** um agente ou humano consegue criar um projeto, construir mundos e gameplay por código, importar assets, iniciar o jogo, testar mecânicas, observar cenas e estados, simular multiplayer, corrigir erros e gerar build web **sem jamais abrir o editor visual**.

**Princípios atualizados (ordem de prioridade):**

1. **Code is source of truth:** TypeScript e arquivos declarativos versionados; zero estados ocultos em UI.
2. **No Editor Dependency:** CLI/MCP/SDK têm capacidades suficientes para workflow completo.
3. **Agent Observability:** estado estruturado, timeline de eventos, traces, screenshots, vídeo e métricas acessíveis programaticamente.
4. **Tool-driven playtesting:** controle de relógio, step, input, snapshots, replay, asserts e testes de regressão; suportar iteração autônoma.
5. **2D/3D-ready:** mundos, componentes, physics/render adapters independentes; pipelines específicos.
6. **Multiplayer-first-capable:** separação entre simulação compartilhada, cliente e servidor, perfis de netcode por gênero.
7. **Git-native:** mudanças em arquivos revisáveis; branches/worktrees e histórico de builds/testes rastreáveis a commit.
8. **Cloud-optional:** builds, servidor local, CLI e MCP sem login/assinatura; serviços hospedados opcionais.
9. **Visualize, don't constrain:** preview e observabilidade como primeira interface; edição visual complexa apenas depois.
10. **Approachable, extensible, secure:** APIs TypeScript simples, sistemas prontos, extensões com permissões claras e execução isolada.

**Não queremos:** uma ferramenta que só converte prompt em demo; plugin de chatbot colado em editor; ações exigindo clique humano em telas; promessa impossível de multiplayer uniforme para todo gênero; engine proprietária que impede self-hosting/exportação; simulações sem testes ou diagnóstico.

**Equivalente aspiracional:** 'Unity simplificada' em potência de runtime, mas DX de **IDE/CLI agent-native**, não réplica do editor de cenas da Unity no MVP.

## 3. Público-alvo, posicionamento e diferenciais

**Público inicial preferencial:** desenvolvedores web/TypeScript que querem fazer jogos, desenvolvedores indie solo/pequenas equipes, criadores de jogos multiplayer que não desejam construir backend do zero, e pessoas que hoje começam mas têm dificuldade de terminar e publicar projetos.

**Público secundário:** equipes Unity/Godot/GameMaker curiosas com alternativas, studios browser-first, educadores e makers interessados em automação com agentes.

**Não presumir:** que a comunidade já quer migrar de Unity ou GameMaker apenas por haver IA. Demonstrar ganho mensurável no fluxo de desenvolvimento, estabilidade, controle, documentação e deploy.

**Diferenciais combinados:**

1. Interface estilo IDE com visualização contextual de cenas, prefabs, código, assets, bancos e serviços.
2. Agentes que **editam e testam** o jogo de ponta a ponta, não só geram código.
3. Sistema de componentes + kits prontos, editáveis em TypeScript.
4. Multiplayer integrado, com presets por gênero e Play local de múltiplos clientes.
5. BaaS/Game Cloud opcional para publicar e operar jogos rapidamente.
6. Git nativo com visual diffs, rollback e colaboração com agentes.
7. Engine e runtime open source; possibilidade de self-host do servidor e do backend conforme licença/escopo.

Concorrentes/alternativas mencionados na discussão: Unity, GameMaker, Godot, GDevelop, Phaser/Phaser Editor/Phaser AE, Cocos Creator, Excalibur.js, Rogue Engine e Estella. São referências de produtos e funcionalidades existentes, não um estudo comparativo exaustivo validado neste documento. As características e versões de mercado precisam de checagem antes de decisões comerciais.

## 4. Matriz de decisões — estado em 29/11/2026

| Assunto | Estado | Direção / restrição |
|---|---|---|
| Paradigma | **Confirmado** | 100% **code-first + agent-native**, IDE/preview como suporte |
| Prioridade MVP | **Confirmado** | **Agent Runtime, CLI, MCP, gameplay real 2D/3D, testes, build Web** |
| Editor visual | **Adiado** | Nunca requisito para criar jogo, prefab, cena ou build; futuro opcional |
| Studio UX | **Confirmado** | Monocromático, minimalista, espaçado; layouts históricos são referência de estilo |
| Primeira UI | **Direção confirmada** | Browser preview/local dev tools; desktop completo posteriormente |
| Linguagem | **Confirmado** | TypeScript para engine e jogos; módulos server/client/shared |
| Open source | **Intenção confirmada** | Runtime, CLI e MCP abertos; licença exata pendente |
| Git/GitHub | **Confirmado** | Git nativo; GitHub opcional; diffs por código e arquivos |
| Dados de cena | **Revisão de arquitetura** | TypeScript declarativo e assets textuais; canônico e compilável; AST roundtrip não é prioridade |
| Core ECS + Scene Graph | **Proposta** | Decidir após spike; interfaces independentes de renderer |
| Renderer 2D / 3D | **Proposta** | PixiJS / Babylon.js como possíveis adapters |
| Física 2D / 3D | **Proposta** | Rapier com provas de headless e reprodução de simulação |
| Multiplayer | **Confirmado em visão** | Servidor autoritativo, prediction/reconciliation, lobbies e testes automáticos; estratégia por gênero |
| Framework multiplayer | **Proposta** | Adapter sobre Colyseus, não acoplamento de API pública |
| Social / Game Cloud | **Confirmado em visão, pós-MVP** | Login, saves, ranking, amigos, chat, parties, matchmaking, hosting |
| Build Web | **Confirmado** | Web bundle JS/WASM/assets; build Node headless separado quando multiplayer |
| Export desktop/mobile | **Roadmap futuro** | Não bloqueia build Web; sem promessa nativa inicial |
| CLI/MCP | **Confirmado** | Criar/dev/inspect/playtest/build sem Studio |
| Agent Runtime | **Foco principal confirmado** | Plan-act-observe-test-fix, contexto, ferramentas, testes, replays, métricas |
| UI integrada de agentes | **Confirmado como objetivo** | Chat + execução + previews de alterações; não bloquear agentes externos |
| Electron / Monaco | **Proposta futura** | Não bloquear POC com essas escolhas |
| Nome e logo | **Em aberto** | 'Studio' placeholder; símbolo de camadas minimalista |
| Preço Pro | **Hipótese** | Nunca prometer US$19 como aprovado |

**Regra:** documento histórico não cria decisão técnica automaticamente; quando houver divergência, RFC/ADR recente e esta matriz prevalecem.

## 5. Os cinco produtos / domínios do ecossistema

1. **Studio Desktop:** projeto, filesystem, editor visual, code editor, inspectors, asset browsers, debugging, agentes e build/publish.
2. **Engine Core + Runtime:** ECS, cenas, componentes, ciclos de execução, renderização 2D/3D, física, input, áudio, animação e UI.
3. **AI / Agent Layer:** MCP server, ferramentas estruturadas, assistente integrado, execução de testes, leitura de logs/estado e propostas de alteração.
4. **Game Cloud & Social:** autenticação, DB, saves, rankings, multiplayer cloud, matchmaking, chat, amigos, parties, analytics, storage e deploy.
5. **Game Systems / Registry:** bibliotecas oficiais de gameplay, kits de starter, plugins de terceiros e marketplace futuro.

**Comercialmente:** a engine open source seria canal de adoção; IA hospedada e Game Cloud podem representar receita recorrente, sem que uma conta cloud seja exigida para exportar.

---

# PARTE II — EXPERIÊNCIA, UI/UX E MARCA

## 6. Direção visual aprovada

O usuário rejeitou explicitamente os primeiros mockups “gamer”, excessivamente coloridos e densos, com violetas/cianos neon e muito ruído. O conceito a preservar é **minimalista, sério, espaçado e monocromático**. A interface se parece com uma IDE profissional, não um launcher de jogos.

### Referência aprovada pelo usuário

![Referência explicitamente aprovada pelo usuário: duas variações de layout, uma focada em cena e outra em cena + código.](assets/referencia-aprovada-layout.jpg)

A imagem original mostra dois padrões aceitos:

- **Layout 1 — Produção / Foco em cena:** uma tela com viewport grande, Explorer com projeto, abas, Inspector modular, Console inferior, botões Play/Build/Publish.
- **Layout 2 — Código + Cena / Workflow integrado:** tela dividida no centro entre `Arena.scene` e `Player.ts`, Explorer à esquerda, Inspector à direita, Console embaixo.

O usuário pediu posteriormente **três imagens separadas, cada uma sendo uma tela inteira**, mantendo exatamente essa estética. As três referências individuais ficaram assim:

### Tela 01 — Scene Editor / foco em cena

![Tela completa de edição de cena, visual monocromático e Inspector.](assets/tela-01-scene-editor.png)

### Tela 02 — Cena e código lado a lado

![Tela completa de edição integrada de cena e TypeScript.](assets/tela-02-scene-code.png)

### Tela 03 — Multiplayer e serviços

![Tela completa de multiplayer com room local, prévia 3D e configurações.](assets/tela-03-multiplayer.png)

As imagens são **conceitos ilustrativos gerados**, não capturas de software funcional. Seu texto e alguns campos de interface podem conter inconsistências visuais; o **padrão estético e a organização** são a referência principal, não as strings geradas.

### Paleta e identidade (propostas que preservam a direção escolhida)

| Token | Valor de referência | Uso |
|---|---|---|
| Background | `#111111` | Janela e áreas base |
| Surface | `#1C1C1C` | Sidebars e painéis |
| Elevated | `#292929` | Inputs, hover, cards leves |
| Text muted | `#8E8E8E` | Metadados e labels |
| Text primary | `#E8E8E8` | Texto principal |
| White | `#FFFFFF` | Ícones e destaques raros |

**Outras regras:** bordas muito discretas; sombras quase inexistentes; espaçamentos coerentes (base 4/8/12/16/24 px); tipografia sans legível; monoespaçada para código; ícones lineares pequenos; sem gradiente, glow, neon, glassmorphism ou cores decorativas. Cores funcionais só quando comunicam estado (erro, aviso, sucesso), e gizmos 3D podem usar as cores convencionais de eixos.

**Marca:** um símbolo geométrico extremamente simples, possivelmente representando **camadas empilhadas**, cena, planos ou uma stack. O mockup mostra “Studio” com um ícone de camadas, mas **o nome de marca não foi decidido**. Nenhuma identidade complexa ou mascote foi aprovada. O logotipo deve funcionar pequeno (favicon/ícone de app).

## 7. Studio e Preview — nova estratégia de interface

### MVP: interface de observabilidade e execução (não editor visual completo)

- **Activity bar / explorer:** arquivos de projeto, scenes declarativas, assets, scripts, configs, Git e buscas.
- **Centro contextual:** editor de código, **Game View** (2D/3D em tempo real), dashboard de playtest, visualizador de estado, comparador de snapshots, multiplayer client grid.
- **Direita:** **AI Chat/Agent Runs** com etapas, chamadas de ferramentas, testes e diffs. Inspector de entidade e árvore de cena em **modo leitura** no MVP.
- **Abaixo:** terminal, stdout/stderr, problemas TypeScript, timeline, profiler, rede, build output, logs estruturados, estado do teste.
- **Ações essenciais:** `Play`, `Pause`, `Step`, `Reset`, `Capture`, `Replay`, `Test`, `Build Web`, `Run Local Server`, `Simulate Clients`, `Publish` (mais tarde).
- **Sem obrigatoriedade:** gizmos de manipulação, drag-and-drop de entidades, edição bidirecional de AST, visual scripting, material graph e animation timeline.
- **Primeira implementação pode ser `localhost`:** CLI inicia dev server; navegador exibe Game View, debugger e painel de agente. Quando a DX for validada, empacotar a experiência em desktop sem reescrever runtime.

### Design preservado

A referência **aprovada visualmente** é `assets/referencia-aprovada-layout.jpg` e os três mockups separados. Preservar cor quase monocromática, espaçamento, tipografia, hierarquia e símbolo de camadas. **Não interpretar a presença de Inspector editável nos mocks como prioridade de MVP.** As telas representam a direção estética do Studio futuro, não contrato funcional da fase inicial.

### Fluxos de uso prioritários

1. `engine create` → projeto com template 2D ou 3D → `engine dev` → navegador abre Game View com logs em tempo real.
2. Agente usa CLI/MCP para criar entidades, alterar código e importar assets; HMR reinicia ou aplica update preservando integridade de estado.
3. Usuário acompanha o preview e pode interagir com gamepad/teclado; agente controla input programaticamente e inspeciona estado.
4. `engine test` inicia teste determinístico/headless, captura rastreio e screenshot e retorna artefatos.
5. `engine test multiplayer` inicia servidor + múltiplos clientes e simula jitter/latência/perda de pacotes; comparação visual/estruturada.
6. `engine build --target web` produz cliente estático; multiplayer gera também servidor Node; builds rastreáveis por Git commit.
7. Mais tarde, app desktop com Monaco, Activity Bar, Explorer, Game View e agentes integrados.

### Arquivos abertos no centro (MVP)

| Item | Visão | Edição inicial |
|---|---|---|
| `*.scene.ts` | preview da cena renderizada e origem TS | por código/agente |
| `*.ts` | editor TypeScript | por código/agente |
| `*.prefab.ts` | preview de prefab + schema | por código/agente |
| `*.glb`/`*.gltf`, imagens, áudio | preview/import metrics | assets externos e comandos |
| `game.config.ts`, `network.config.ts` | editor TS + diagnósticos | por código/agente |
| `*.test.ts`, trace, snapshot | test runner, replay e diff | testes por código |
| Git changes | diff texto + artefatos de teste | Git/worktree |

### Onboarding sem dependência de aplicativo

`npx <nome-cli> create` (nome definitivo ainda não definido), comando de desenvolvimento e browser preview. Zero exigência de login ou infraestrutura cloud. Templates devem inicializar um jogo jogável, inclusive com assets de placeholder e teste de smoke.

# PARTE III — ARQUITETURA DA PLATAFORMA

## 8. Visão lógica de alto nível — CLI/Agent Runtime em primeiro lugar

```text
Developer / Claude Code / Codex / Other Agent
                     │
              CLI + MCP Tools  <──►  optional AI Chat UI
                     │
       ┌─────────────▼────────────────────────┐
       │ Agent Runtime / Orchestrator          │
       │ context • permissions • tasks         │
       │ exec • introspection • tests • diffs  │
       └─────────┬─────────────┬──────────────┘
                 │             │
             filesystem    Test/Control Protocol
          TS/assets/git     (IPC/WebSocket loopback)
                 │             │
          ┌──────▼─────────────▼───────────┐
          │ Engine CLI + Build + Dev Host   │
          └──────────────┬─────────────────┘
                         │
                SHARED ENGINE CORE
             ECS • Worlds • Events • Timing
                         │
          ┌──────────────┴────────────────┐
          ▼                               ▼
   Client Runtime                  Headless Server
  2D/3D + audio/input           simulation/netcode
          │                               │
          └──────────────┬────────────────┘
                         ▼
                  Optional Game Cloud
                 auth/social/saves/deploy

Browser Preview / future Desktop Studio subscribes to
runtime state, frames, logs, metrics and test runs.
```

**A fonte da verdade é o projeto no disco**, não o estado do painel. CLI, MCP, scripts e editor são clientes da mesma API de projeto e do mesmo protocolo de execução. Game runtime continua independente de UI; servidor sem DOM, GPU ou dependências de editor. O agente deve operar mesmo com o preview fechado. O preview não deve executar automaticamente código não confiável sem permissões e isolamento apropriados.

## 9. Stack indicada e justificativas

| Domínio | Proposta | Motivo principal / observações |
|---|---|---|
| Studio shell | Electron | Filesystem, Node.js, processos locais, empacotamento; avaliar custo de memória |
| UI | React + TypeScript + Tailwind / design system próprio | Produtividade e componentes reaproveitáveis |
| Code editor | Monaco | Sintaxe, language services, editor IDE |
| Core | TypeScript + ECS/Scene Graph próprios | Contratos com agentes, scripts, dados e servidor |
| 2D renderer | PixiJS | Renderização 2D browser-first |
| 3D renderer | Babylon.js | Renderização 3D web, câmeras, materiais, animações, lights |
| 2D physics | Rapier 2D WASM | Física com bindings JS/WASM |
| 3D physics | Rapier 3D WASM | Física compartilhável entre client/server headless |
| Multiplayer core adapter | Colyseus | Rooms, presença, state synchronization e distribuição |
| AI/MCP | MCP SDK oficial + Agent Gateway / adapters de modelos | Integração com agentes externos e assistente BYOK |
| Build | Vite + esbuild + asset pipeline própria | Bundles web e etapas de assets; server bundle separado |
| Cloud API | Node.js + TypeScript | Mesma linguagem em toda stack |
| DB | PostgreSQL | Projetos, identidades, saves, social, configurações |
| Cache/queues/presence | Redis | Presença, coordenação, filas e dados efêmeros |
| Storage | S3 / R2 | Assets, builds, snapshots e backups |
| Repo | pnpm + Turborepo | Monorepo, builds incrementais, pacotes |
| Editor/workspace versioning | Git / Git LFS / GitHub opcional | Artefatos textuais e binários, colaboração |

Essas escolhas exigem **provas técnicas curtas**. Renderers e netcode são plugins/adapters; não gravar APIs específicas de fornecedores nos modelos de cena.

## 10. Organização inicial do monorepo

```text
engine/
├── apps/
│   ├── studio/                 # Electron desktop + React
│   ├── cloud-dashboard/       # Console da plataforma
│   ├── cloud-api/             # Control plane / backend modular
│   ├── matchmaking-service/   # Inicialmente módulo, extraível depois
│   ├── game-allocator/        # Agenda e aloca processos de jogo
│   └── build-worker/          # Builds isolados
│
├── packages/
│   ├── core/                  # World, systems, lifecycle
│   ├── ecs/                   # Entity/Component/query/scheduler
│   ├── scene/                 # Scene Graph, prefabs, hierarchy
│   ├── serialization/         # Schemas, references, migrations
│   ├── scripting/             # User scripts, module lifecycle
│   ├── math/                  # Vec2/Vec3/Quaternion, etc.
│   ├── renderer-api/          # Contratos de render
│   ├── renderer-2d/           # Pixi adapter
│   ├── renderer-3d/           # Babylon adapter
│   ├── physics-api/
│   ├── physics-2d/            # Rapier2D adapter
│   ├── physics-3d/            # Rapier3D adapter
│   ├── animation/
│   ├── audio/
│   ├── input/
│   ├── game-ui/
│   ├── editor-core/           # Commands, history, project model
│   ├── editor-ipc/            # Contratos de processos
│   ├── asset-pipeline/
│   ├── build-system/
│   ├── runtime-client/
│   ├── runtime-server/
│   ├── multiplayer/           # SDK abstrato
│   ├── multiplayer-colyseus/  # Adapter
│   ├── netcode/               # Prediction/replication contracts
│   ├── cloud-sdk/
│   ├── social-sdk/
│   ├── ai-agent/
│   ├── mcp-server/
│   ├── test-runner/
│   └── cli/
│
├── game-systems/
│   ├── character-controller/
│   ├── inventory/
│   ├── combat/
│   ├── dialogue/
│   ├── quests/
│   ├── lobby/
│   ├── friends-ui/
│   └── chat-ui/
│
├── templates/
│   ├── blank-2d/
│   ├── platformer-2d/
│   ├── rpg-2d/
│   ├── basic-3d/
│   ├── fps-3d/
│   ├── multiplayer-arena/
│   └── turn-based/
│
├── examples/
│   ├── core-headless/
│   ├── render-2d/
│   ├── render-3d/
│   ├── netcode-reconciliation/
│   └── cloud-auth-save/
│
├── docs/
└── pnpm-workspace.yaml
```

A árvore é **mapa de responsabilidades**, não exigência de criar todos os pacotes/serviços de uma vez. Ao iniciar, unir módulos pequenos onde isso diminuir complexidade e preservar fronteiras via exports e testes.

### Regras mínimas de dependência

- `core/ecs/scene` → sem renderer, sem Node exclusivo, sem Electron e sem Cloud.
- `renderer-2d/3d` → conhecem interfaces de mundo/componente, mas não comandam ciclo de jogo.
- `runtime-server` → sem gráficos, sem editor, sem browser globals.
- `multiplayer` → API pública independente do Colyseus; adapter encapsula protocolo.
- `cloud-sdk` → sem dependência da UI do Studio.
- `build-system` → executável via CLI/headless; Studio apenas invoca.
- `mcp-server` → fala com editor-core/project service via ferramentas validadas, não manipula React diretamente.

# PARTE IV — CORE, CENAS, 2D E 3D

## 11. Modelo de mundo: ECS + Scene Graph

**Hipótese arquitetural central:** usar um híbrido de ECS e Scene Graph.

- **Entities:** identidades estáveis em runtime; IDs editoriais persistentes para serialização/Git.
- **Components:** dados com schema tipado; preferir composição, não herança profunda.
- **Systems:** processamento por fase/tick, com dependências e ordenação declaradas.
- **Scene Graph:** pais, filhos, hierarquia, agrupamentos, transformações e prefabs.
- **Scene:** conjunto de entidades e recursos, carregável descarregável/aditivamente.
- **Prefab:** template instanciável com overrides estáveis, variantes e dependências.
- **Resources/Assets:** referências por ID, não apenas string de path; importador com `.meta`.
- **World:** contém entidades/systems/fases, independente de renderer e UI.

O Scene Graph serve à navegação visual, transformações de hierarquia e composição. O ECS define a simulação e o processamento. Uma entidade pode ter `Transform3D`, `MeshRenderer`, `RigidBody3D`, `CapsuleCollider3D`, `NetworkIdentity` e scripts.

### Lifecycle e ordem dos sistemas

Proposta de pipeline por frame:

```text
START (criar World, carregar scene, resolver referências)
    ↓
INITIALIZE / AWAKE (construir sistemas e iniciar componentes)
    ↓
PER-FRAME
    ├── read input
    ├── fixed tick loop (0..N steps)
    │   ├── process local/network inputs
    │   ├── gameplay pre-physics systems
    │   ├── physics.step(fixedDt)
    │   ├── collision and gameplay post-physics
    │   ├── authoritative snapshot/network bookkeeping
    │   └── scripted fixedUpdate
    ├── variable update (UI, animation, camera, non-deterministic effects)
    ├── interpolation / presentation
    └── render
    ↓
STOP / UNLOAD (cleanup, dispose listeners, buffers, assets)
```

Definir quem possui o tempo fixo, como o acumulador age após frames longos, quantos steps máximos são permitidos e o que roda no servidor. Dev e play mode devem ser isolados: alterações no jogo durante execução não necessariamente modificam arquivos da cena, salvo ação explícita de **Apply Changes**.

### Componentes definidos por schema

API ilustrativa:

```ts
import { defineComponent } from "@engine/core";
import { z } from "zod";

export const Health = defineComponent({
  id: "game.health",
  version: 1,
  name: "Health",
  schema: z.object({
    max: z.number().min(1).default(100),
    current: z.number().min(0).default(100),
    regeneration: z.number().default(0),
  }),
});
```

Uma única definição de schema deve poder alimentar: validação de dados, UI do Inspector, documentação, serialização, geração de tipos, ferramentas MCP e verificação de versões. Em runtime de produção, avaliar transformar os schemas em codecs/validadores enxutos para não carregar desnecessariamente todo o overhead de ferramentas de desenvolvimento.

### APIs conceituais de Core

```ts
export type Dimension = "2d" | "3d";
export type EntityId = string;

export interface GameWorld {
  readonly dimension: Dimension;
  createEntity(options?: { editorId?: string }): EntityId;
  destroyEntity(id: EntityId): void;
  addComponent<T>(entity: EntityId, type: ComponentType<T>, data: T): void;
  query<T>(type: ComponentType<T>): Iterable<[EntityId, T]>;
  step(fixedDeltaSeconds: number): void;
}

export interface GameSystem {
  id: string;
  phase: "input" | "pre-physics" | "physics" | "post-physics" | "presentation";
  update(world: GameWorld, dt: number): void;
}
```

Os contratos reais devem contemplar pools de memória, referências inválidas, snapshots, consultas eficientes, ciclo de vida, extensibilidade e threading. Estes trechos não são garantidos como API final.

## 12. Base 2D e 3D desde o primeiro dia

**Decisão de design:** não fazer um Core intrinsecamente 2D. `Scene` e `World` sabem qual dimensão e quais capabilities estão ativos. 2D e 3D compartilham ECS, programação, assets pipeline, rede, Cloud e sistema de edição, mas usam adaptadores próprios de render, colisão, luz e animação.

| Área | 2D | 3D |
|---|---|---|
| Rendering | PixiJS (proposta) | Babylon.js (proposta) |
| Physics | Rapier 2D (proposta) | Rapier 3D (proposta) |
| Transform | `Transform2D` | `Transform3D` (quat/scale/position) |
| Sprite / Mesh | `SpriteRenderer` | `MeshRenderer`, `SkinnedMeshRenderer` |
| Camera | Orthographic / 2D | Perspective / orthographic |
| Colliders | Box2D, Circle2D, Polygon | Box3D, Sphere, Capsule, Mesh |
| Animation | Sprite/tween/skeletal 2D | Skeletal 3D/state machines |
| Lighting | Sistema 2D opcional | Directional/Point/Spot, environment |
| Common | World, systems, entity ID, input, scripting, events, social, net, Cloud | Mesma infraestrutura |

### Adapters isolados

```ts
export interface RendererAdapter {
  init(surface: RenderSurface): Promise<void>;
  prepare(world: ReadonlyWorld): Promise<void>;
  render(world: ReadonlyWorld, alpha: number): void;
  resize(width: number, height: number): void;
  dispose(): void;
}

export interface PhysicsAdapter {
  init(settings: PhysicsSettings): Promise<void>;
  syncToPhysics(world: GameWorld): void;
  step(fixedDt: number): void;
  syncFromPhysics(world: GameWorld): void;
  raycast(query: RaycastQuery): RaycastHit[];
  dispose(): void;
}
```

**Nota:** interfaces abstraídas demais podem esconder recursos sofisticados dos renderers. Permitir escape hatch/adapters especializados sem contaminar os dados canônicos. Render graph, materials/shaders, streaming de asset e animações avançadas deverão ter specs específicas.

### Cena 3D simples — dados ilustrativos

```ts
import { defineScene } from "@engine/core";

export default defineScene({
  id: "main-level",
  dimension: "3d",
  entities: [
    {
      name: "Player",
      components: [
        { type: "Transform3D", position: [0, 1, 0] },
        { type: "MeshRenderer", mesh: "asset://player-model" },
        { type: "RigidBody3D", bodyType: "dynamic" },
        { type: "CapsuleCollider3D", radius: 0.5, height: 1.8 },
        { type: "NetworkIdentity", authority: "server" },
      ],
    },
  ],
});
```

**Observação de formato:** durante a conversa apareceram cenas declaradas em TypeScript **e** cenas persistidas como JSON textual. Isso não é necessariamente contraditório, mas **exige decisão formal**: recomendar **JSON canônico como formato autoral de cenas/prefabs**, com helpers TS opcionais para gerar/instanciar cenas. Arquivos `.scene.json` são mais simples de indexar, diffar e editar programaticamente com garantias de schema. Não tornar execução arbitrária de TS necessária para ler scene no editor. Registrar como decisão pendente do RFC-001.

### Requisitos de 3D na primeira prova

- Importar e visualizar `.glb/.gltf` (somente o conjunto de features suportado).
- Suporte a transform 3D, câmera, mesh/material básicos e iluminação.
- Rigidbody3D + collider + raycast.
- Teste de cena 3D com três ou mais objetos e movimentação simples.
- Headless Physics World executando em Node.js sem GPU.
- Verificar renderização em browser/WebGL primeiro, WebGPU progressivo conforme suporte.

**Não prometer na primeira entrega:** pipeline completo AAA de 3D, shaders de produção, bake sofisticado, terrenos gigantes, pathfinding completo, editor de animação avançado ou exportação nativa de console.

## 13. Serialização, projetos, prefabs e arquivos de jogo

### Propriedades essenciais do formato

- Textual e amigável ao Git; estável sob save repetido (sem reordenação aleatória).
- IDs persistentes para cenas, entidades, componentes e assets.
- Referências resolvidas por IDs/URI canônicas e `.meta` de importação.
- Versionamento de schema por recurso e migrações explícitas.
- Formato legível e diffável; evitar dados internos descartáveis nos arquivos.
- Separar dados de editor, dados de runtime e artefatos gerados/cache.
- Ordenação determinística, normalização de floats, regras para defaults.
- Prefabs e variantes com override semântico; merge de overrides e conflitos.
- Integridade e detecção de referências perdidas/asset órfão.

Exemplo **esquemático** (não schema definitivo):

```json
{
  "schemaVersion": 1,
  "id": "scene-arena-001",
  "name": "Arena",
  "dimension": "3d",
  "entities": [
    {
      "id": "entity-player-001",
      "name": "Player",
      "parentId": null,
      "components": [
        {
          "id": "component-transform-001",
          "type": "core.Transform3D",
          "version": 1,
          "data": { "position": [0, 1, 0], "rotation": [0, 0, 0, 1], "scale": [1, 1, 1] }
        },
        {
          "id": "component-mesh-001",
          "type": "render.MeshRenderer",
          "version": 1,
          "data": { "meshAssetId": "asset-player-mesh" }
        }
      ]
    }
  ]
}
```

**Importante:** `.meta` deve associar arquivo físico a ID imutável; mover/renomear o arquivo não quebra referências. Modificar asset binário não muda seu ID, mas muda hash de conteúdo e invalida cache.

### Hierarquia concreta de projeto (proposta)

```text
my-game/
├── .git/
├── .gitignore
├── .gitattributes
├── package.json
├── pnpm-lock.yaml
├── tsconfig.json
├── game.config.ts
├── engine.lock.json
├── scenes/
│   ├── MainMenu.scene.json
│   └── Arena.scene.json
├── prefabs/
│   ├── Player.prefab.json
│   └── Enemy.prefab.json
├── src/
│   ├── client/
│   │   ├── main.ts
│   │   ├── PlayerCamera.ts
│   │   └── HUD.ts
│   ├── server/
│   │   ├── ArenaRoom.ts
│   │   └── MatchRules.ts
│   └── shared/
│       ├── PlayerMovement.ts
│       └── WeaponDefinitions.ts
├── assets/
│   ├── models/player.glb
│   ├── models/player.glb.meta.json
│   ├── textures/
│   ├── audio/
│   └── animations/
├── multiplayer/
│   └── network.config.ts
└── .engine/
    └── cache/              # ignorado
```

### Hot reload e editor command bus

O **modelo de projeto canônico** é o código e os arquivos versionados. A CLI e o MCP devem compartilhar validação/Project API; comandos visuais futuros também usarão a mesma API, sem se tornarem requisitos da v1. `EditorCommand` é exemplo de API futura, não a fonte de verdade.

```ts
interface EditorCommand<TPayload> {
  type: string;
  payload: TPayload;
  validate(context: ProjectContext): ValidationResult;
  apply(project: ProjectModel): CommandResult;
  invert?(before: ProjectModel): EditorCommand<unknown>;
}
```

Exemplos: `CreateEntity`, `AddComponent`, `SetComponentProperty`, `ReparentEntity`, `CreatePrefab`, `ImportAsset`, `RenameAsset`, `SetSceneMetadata`. Cada comando deve registrar efeitos e oferecer undo/redo quando seguro. Alterações de arquivos via editor externo disparam watcher → parse → validação → atualização do Project Model, evitando sobrescrever edições concorrentes silenciosamente.

**Separar:** undo local do editor, transações da IA, commits Git e snapshot do play mode. São mecanismos relacionados, porém distintos.

---

# PARTE V — MULTIPLAYER E NETCODE

## 14. Visão de multiplayer como produto nativo

O usuário explicitou que quer **todo o sistema**: criação e gestão de servidores, sincronização, client-side prediction, server reconciliation, versatilidade entre gêneros, salas, matchmaking, chat e amigos. A proposta deve ser uma **plataforma de networking pronta para uso**, não somente uma biblioteca de WebSocket.

O desenvolvedor deve poder criar `New Project → Multiplayer FPS 3D`, apertar `Play → Simulate 2 Players` e obter servidor local + dois clientes; o mesmo projeto poderá gerar um build de servidor e publicar no Cloud.

### Camadas de multiplayer

1. **Transport/Session:** conexões, autenticação, mensagens, reconexão, criptografia pelo transporte.
2. **Room Lifecycle:** join/leave, slots, ready state, teams, spectators e timeout.
3. **Replication:** entidades de rede, snapshots/deltas, priority, interest management.
4. **Netcode Simulation:** fixed ticks, command buffers, prediction, reconciliation, interpolation/extrapolation limitada.
5. **Game Rules / Authority:** servidor controla dano, pontuação, inventário, resultados e valida inputs.
6. **Matchmaking / Allocation:** encontrar/salvar salas, escolher região, iniciar capacidade.
7. **Social:** amigos, presença, parties, convites, texto, bloqueios (independente da Room).
8. **Operations:** métricas, latência, logs, debugging, rate limit e controle de versões.

Colyseus foi proposto como **adapter inicial**, pois evita implementar toda a camada de Rooms e sincronização. Nossa API pública não deve expor tipos concretos de Colyseus nas interfaces dos usuários; versões e limites de features devem ser verificados na POC.

## 15. Presets por gênero — mesma experiência, estratégias distintas

| Preset | Exemplos | Necessidades |
|---|---|---|
| `realtime-authoritative` | FPS, arena, plataformas PvP | Prediction, reconciliation, interpolation, lag compensation seletiva |
| `realtime-casual` | Co-op, party games, RPG pequeno | Authoritative sync, eventos, smoothing |
| `turn-based` | Cartas, xadrez, estratégia por turno | Action validation, transaction, timers, histórico/reconnect |
| `deterministic-lockstep` | RTS/simulações compatíveis | Inputs por tick, simulação determinística, checksums, rollback quando aplicável |
| `persistent-world` | RPG online/MMO | Instâncias/zonas, AOI, persistência, handoff, shards |

**Ponto crítico:** `persistent-world/MMO` é meta arquitetural de futuro; não anunciar como completo no MVP. Um FPS e um jogo de cartas não deveriam usar a mesma sincronização por obrigação.

### Configuração ilustrativa

```ts
import { defineMultiplayer } from "@engine/net";

export default defineMultiplayer({
  mode: "realtime-authoritative",
  simulation: {
    tickRate: 30,
    snapshotRate: 15,
    prediction: true,
    reconciliation: true,
    interpolation: true,
    lagCompensation: true,
  },
  matchmaking: {
    maxPlayers: 12,
    regions: ["sa-east", "us-east"],
  },
  network: {
    interestManagement: "spatial",
    reconnectTimeoutSeconds: 30,
  },
});
```

Esses números são **exemplos de UX/API**, não defaults otimizados. Latência, tamanho das entidades, FPS desejado e custo devem determinar tick/snapshot rates por preset.

## 16. Fluxo de prediction e reconciliation

```text
CLIENT                       SERVER
read input(seq=42)           │
    ├─ predict locally       │
    ├─ render immediately    │
    └──── input 42 ─────────►│ validate input + simulate fixed tick
                             │ compute official state + ack=42
    ◄──────── snapshot ──────┤
    ├─ restore authoritative │
    ├─ discard ACKed inputs  │
    ├─ replay pending inputs │
    └─ smooth visual error   │
```

Para o jogador local: simular input imediatamente, enviar ao servidor, receber estado oficial e `ack`, restaurar estado e reaplicar inputs pendentes quando apropriado. Para outros jogadores: interpolar snapshots recebidos e aplicar estratégias de extrapolação conservadoras. Para armas hitscan: manter buffers temporais e compensação de lag validada no servidor.

**Os fundamentos necessários:** IDs/sequence de input, buffers limitados, snapshot versions, tick compartilhado, clock sync, fixed timestep, limites de extrapolação, thresholds de snapping/smoothing, validação de velocidade e anti-exploit. Em física complexa, determinismo cross-platform deve ser testado; usar Rapier não garante determinismo de todo o jogo se scripts, randômicos e ordem de execução diferirem.

### Exemplo: função compartilhada de movimento

```ts
export type MoveInput = { horizontal: number; vertical: number };
export type Position = { x: number; y: number };

export function simulateMovement(
  position: Position,
  input: MoveInput,
  dt: number
): Position {
  const speed = 5;
  return {
    x: position.x + input.horizontal * speed * dt,
    y: position.y + input.vertical * speed * dt,
  };
}
```

O mesmo módulo pode rodar no cliente e no servidor. Isto é só uma demonstração sem colisões, aceleração, limite de velocidade ou políticas de segurança.

### Contrato de predição (proposta mais robusta)

```ts
type InputFrame = {
  sequence: number;
  tick: number;
  axes: [number, number];
  buttons: number;
};

type PlayerSnapshot = {
  tick: number;
  lastProcessedSequence: number;
  position: [number, number, number];
  velocity: [number, number, number];
};

interface PredictedController {
  simulate(state: PlayerState, input: InputFrame, fixedDt: number): PlayerState;
  reconcile(snapshot: PlayerSnapshot, pendingInputs: InputFrame[]): PlayerState;
}
```

**Não expor write indiscriminado de estado aos clientes.** Componentes como `Health`, `Kills`, `Inventory` são exclusivamente mutáveis pelo servidor; o cliente somente emite comandos de intenção. `NetworkTransform` pode sincronizar posição enquanto controles de character/prediction tratam a movimentação.

## 17. Entidades e componentes de rede

Componentes oficiais planejados:

- `NetworkIdentity` — identidade networked, ownership, authority.
- `NetworkTransform` — campos/quantização, snapshots, smoothing.
- `NetworkAnimator` — parâmetros e eventos animados.
- `NetworkPlayerController` — capturar input, prever/reconciliar.
- `NetworkRigidbody` — sincronização de física conforme preset e política.
- `NetworkInventory` — inventário validado no servidor.
- `NetworkHealth` — saúde/dano e eventos de impacto.
- `NetworkRoom` / `LobbyComponent` — controles de sala/party.
- `NetworkSpawn` — spawn, despawn, ownership e lifecycle.
- `InterestZone` — replicação espacial / prioridades.

O sistema de componentes de rede deve permitir política por campo: `server-write`, `owner-observed`, `predicted`, `interpolated`, `event`, `private-owner`, etc. Evitar sincronizar todos os campos de todos os objetos. Alterações de schema precisam ter versionamento de protocolo e verificações de compatibilidade.

## 18. Salas e game server por código

```ts
import { defineRoom } from "@engine/multiplayer";

export const ArenaRoom = defineRoom({
  name: "arena",
  maxPlayers: 12,

  onPlayerJoin(ctx, player) {
    ctx.spawn("Player", {
      owner: player.id,
      position: ctx.spawns.random(),
    });
  },

  onPlayerLeave(ctx, player) {
    ctx.despawnOwnedBy(player.id);
  },

  onTick(ctx, dt) {
    ctx.systems.run("combat", dt);
  },
});
```

Este exemplo ilustra o objetivo **DX-first**. Internamente, a engine registra/adapta Rooms do backend, valida sessão e inputs, administra snapshots e lifecycle; não necessariamente a API final será idêntica.

### Cliente conectando em partida

```ts
import { multiplayer } from "@engine/net";

const room = await multiplayer.joinOrCreate("arena", {
  maxPlayers: 8,
});

room.onPlayerJoin(player => {
  console.log("Player joined:", player.id);
});
```

Deixar claro que `joinOrCreate` simples não cobre sozinho segurança, regiões, matchmaking por habilidade, lobby, times ou reservação de slots de party. São camadas próprias.

### Teste multiplayer local dentro do Studio

- Um clique em `Play > Multiplayer > 2 players` inicia um servidor de desenvolvimento headless.
- Abre duas instâncias de cliente ou viewports isolados com sessões distintas.
- Permite aumentar para 3–8 clientes, conforme recursos da máquina.
- Controles de **latência, jitter, packet loss, disconnect e reconnect simulados**.
- Debug overlays: FPS, ping, snapshots/sec, tráfego, tamanho de estado, fila de inputs, erro de reconciliação, entidades replicadas.
- Logs separados por processo/cliente; ferramenta de inspeção de Room, estado autoritativo e relevância por jogador.
- Cenários automatizados para validação anti-regressão.

### Escalabilidade e isolamento

**Não é um container por jogador ou obrigatoriamente por Room.** Proposta: containers/processos por **deploy de jogo + versão**, podendo hospedar várias Rooms conforme orçamento de CPU/memória. Jogos intensivos podem usar um processo ou container por partida. Cada deploy executa **código não confiável de terceiros**, isolado com recursos, rede, filesystem e credenciais limitados.

```text
Game: Arena  |  version: 1.0.4
Container A: Room 101, Room 102, Room 103
Container B: Room 104, Room 105
New release 1.0.5: new rooms use B version; old rooms drain safely
```

O alocador deve escolher região/capacidade, criar processo caso necessário, anunciar endpoint seguro, controlar health checks e encaminhar partidas. Redis pode apoiar coordenação, mas não deve virar banco de progressão dos jogadores. Planejar graceful drain, updates sem matar salas ativas e version pinning entre cliente e servidor.

## 19. Gêneros: exemplos de necessidades específicas

| Jogo | Perfil | Implementação especial |
|---|---|---|
| FPS 3D | Realtime authoritative | Movement prediction, hitscan validation, lag compensation, weapon recoil, anti-cheat |
| Corrida 3D | Realtime authoritative | Física de veículos, prediction e divergência de colisões |
| Co-op de plataforma | Realtime casual | Spawn cooperativo, sincronização de plataformas e enemies |
| RPG online | Persistent/instances | Persistência, inventário autoritativo, interest management, transição de zonas |
| Jogo de cartas | Turn-based | FSM de turno, ações validadas, logs, replay e timeout |
| RTS | Lockstep ou authoritative | Determinismo, ordenação de inputs, desync detector, snapshots para recuperar |

A engine precisa oferecer **presets e extensibilidade**, não promessa de funcionar sem adaptação em qualquer jogo imaginável.

---

# PARTE VI — GAME CLOUD E SOCIAL

## 20. Game Cloud: BaaS especializado em jogos

O backend integrado foi apontado pelo usuário como um dos **diferenciais mais fortes**. O objetivo é que autenticação, dados, saves, rankings, social, multiplayer hosting e analytics estejam acessíveis no Studio e por SDK TypeScript, mas **sejam opcionais**.

### Serviços iniciais

| Produto Cloud | Recursos esperados |
|---|---|
| `Auth` | Guest, e-mail, provedores externos futuros, sessões e revogação |
| `Game Database` | Dados persistentes, schema, queries e policies |
| `Cloud Saves` | Slots, progressão, sync e conflitos |
| `Leaderboards` | Ranking, season, score validado, anti-fraude básica |
| `Matchmaking` | Busca de partidas por modo/região/atributos e parties |
| `Game Server Hosting` | Deploy, start, scale e health de processos autoritativos |
| `Presence` | Online/offline/in-game e heartbeat |
| `Friends` | Requests, listas, bloqueios |
| `Parties & Invites` | Convites, líder, ready check, matchmaking em grupo |
| `Text Chat` | Party, lobby, room, DM conforme permissões e moderação |
| `Analytics` | Sessões, retenção, eventos e telemetria operacional |
| `Storage` | Assets remotos, imagens, dados binários permitidos |
| `Hosting` | Cliente web em CDN e endereços públicos |

**Chat de voz** poderia ser módulo futuro por introduzir streaming de áudio, custo, infraestrutura e moderação adicionais.

### SDK conceitual do Game Cloud

```ts
import { game } from "@engine/cloud";

const player = await game.auth.signInAsGuest();

await game.saves.set("campaign", {
  level: 5,
  coins: 1200,
  inventory: ["sword", "shield"],
});

const save = await game.saves.get("campaign");
const leaderboard = await game.leaderboards.get("season-01");
```

**Segurança essencial:** o cliente **não pode gravar arbitrariamente** moedas, itens premium, score competitivo ou resultados. Distinguir dados de usuário editáveis, escrita validada por policies e comandos que devem ocorrer exclusivamente em lógica server-side confiável. Nunca expor chaves privilegiadas no bundle web.

### Database visual no Studio

Tabelas/collections ilustrativas:

| Coleção | Campos exemplo |
|---|---|
| `Players` | username, level, xp, coins |
| `Inventory` | playerId, itemId, quantity |
| `Items` | name, rarity, price |
| `Achievements` | playerId, achievementId |
| `Matches` | winnerId, duration, score |

O Studio poderia oferecer editor visual de schema, regras de acesso, navegação de dados de ambiente de desenvolvimento, migrations e tipos TypeScript gerados.

## 21. Social: independência entre identidade e Room

A experiência de amigos/chat deve existir **antes, durante e depois da partida**. Portanto, não atrelar Friends/Chat/Presence ao processo do game server.

```text
Player Identity / Auth
          |
          +-- Friends (request / accept / block)
          +-- Presence (online / in-game / invisible)
          +-- Text Chat (DM / party / lobby / room)
          +-- Parties (leader / invites / ready check)
          +-- Player Profile
          |
          v
Matchmaking -- allocation --> Game Room
```

### SDK social conceitual

```ts
import { game } from "@engine/cloud";

await game.friends.sendRequest("player_123");
const friends = await game.friends.list();
await game.presence.setStatus("online");

const party = await game.parties.create({ maxPlayers: 4 });
await party.invite("player_123");

await game.matchmaking.joinQueue({
  queue: "ranked_2v2",
  partyId: party.id,
});

await game.chat.send({
  channel: "party",
  channelId: party.id,
  message: "Bora jogar!",
});
```

### Identidade de desenvolvedor versus jogador

- **Developer Account:** pessoa/equipe que gerencia projetos, permissões, builds, Cloud, chaves e faturamento.
- **Player Account:** identidade no ecossistema dos jogos; dados e relações vinculados ao jogo/tenant.
- **Modelo inicial sugerido:** identidade **isolada por jogo**, mesmo usando serviços compartilhados; futuro SSO/social cross-game somente com consentimento explícito.
- **Multi-tenancy:** projeto/jogo e organização devem possuir limites de dados e autorização robustos.

### Privacidade, segurança e moderação de chat

Implementar políticas mínimas de bloqueio, rate limits, denúncias, retenção configurável, auditoria do servidor, spam prevention e separação de dados entre jogos. Avaliar LGPD e requisitos adicionais para menores de idade, privacidade e consentimentos. Nunca assumir que presença, lista de amigos ou histórico de mensagens devem ser globais por padrão.

## 22. Cloud topology: Control Plane x Data Plane

```text
DEV / STUDIO
  └─ Build & Publish request
         |
         v
CONTROL PLANE (Cloud API)
  ├─ Organizations / Projects / Environments
  ├─ Auth / Keys / Permissions
  ├─ Build Registry / Artifact metadata
  ├─ Deployment / Rollout / Rollback
  ├─ Matchmaking + Reservation
  ├─ Allocator / Capacity / Regions
  ├─ Billing / Limits / Usage
  └─ Monitoring / Logs
         |
         +-------------------->
                                DATA PLANE (Game Fleet)
                                  ├─ Region sa-east
                                  │   ├─ Node process A [rooms...]
                                  │   └─ Node process B [rooms...]
                                  └─ Region us-east
                                      └─ Node process C [rooms...]

SHARED SERVICES (separados da simulação)
  ├─ Postgres (accounts, saves, matchmaking metadata)
  ├─ Redis (cache, ephemeral presence, queues)
  ├─ S3/R2 (assets, build artifacts, backups)
  └─ Logs/Metrics/Events
```

Em fase inicial, **Cloud API pode ser monólito modular** para reduzir custo operacional; não é necessário um microsserviço por nome na arquitetura. Game-server workers têm isolamento mais forte por executar código de terceiros.

### Fluxo de matchmaking e reserva

1. Cliente autentica jogador e opcionalmente entra em uma party.
2. Envia ticket com modo, região, habilidade e restrições.
3. Matchmaker encontra Room compatível ou solicita nova reserva ao Allocator.
4. Allocator escolhe capacidade/região/versão; se necessário, inicia processo.
5. Serviço reserva slots e emite token temporário de admissão.
6. Cliente recebe endereço e conecta diretamente à Room.
7. Servidor valida identidade, versão e ticket; começa simulação.
8. Ao terminar, escreve resultados autoritativos e libera recursos.

### Ambientes e versões

- Ambientes: `local`, `development`, `staging`, `production`.
- Cada build client/server tem `buildId`, `engineVersion`, `protocolVersion`, `schemaVersion`, `gitCommit` e checksums.
- Nunca fazer deploy em produção usando segredo no bundle cliente.
- Novos deploys devem aceitar novas rooms sem interromper imediatamente sessões ativas.
- Preparar rollbacks de artefatos e **migrations backwards-compatible** de dados críticos.
- Cloud não deve impedir exportação e self-host para quem não usa serviços pagos.

# PARTE VII — AGENTES, MCP E PLAYTEST

## 23. Agent Runtime — principal investimento e diferencial

**Novo centro da arquitetura:** Agent Runtime local que coordena agentes externos ou embutidos, chama CLI/MCP, lê os arquivos e o estado do jogo, inicia processos de dev/server/client, controla inputs e relógio, grava traces, faz verificações, reporta diffs e pode iterar após falhas. **Não é apenas um chatbot ou wrapper do MCP.**

### Contratos de execução e observação

- Runtime Control Protocol: `session.start`, `session.stop`, `session.pause`, `session.resume`, `session.step`, `session.reset`, `scene.load`, `entity.inspect`, `input.send`, `input.schedule`, `camera.capture`, `events.subscribe`, `metrics.snapshot`, `trace.start/stop`, `replay.load`.
- Todos os comandos retornam IDs/erros tipados, podem sofrer timeout/cancelamento e respeitam permissões.
- `observe()` combina estado ECS estruturado, erros, eventos recentes, logs, perf, screenshot e contexto de testes.
- Read-only por padrão; mutação de projeto e execução de processos com policies distintas; publish/segredos com autorizações adicionais.
- Separar o agente que programa da **harness de verificação**, para não confiar em avaliação subjetiva do próprio agente como critério único.
- Expor inspect sem sobrecarga alta: níveis `none/basic/debug/full`, amostragem, limites de payload e filtros por entidade/scene.

### Ferramentas MCP propostas

| Domínio | Exemplos (APIs conceituais) |
|---|---|
| Projeto/FS | `project.inspect`, `files.list`, `files.read`, `assets.import`, `assets.inspect` |
| Cena/entidades | `scene.list`, `scene.load`, `entity.query`, `entity.inspect`, `component.schema` |
| Código | `code.diagnostics`, `code.format`, `code.typecheck`, `project.diff` |
| Execução | `game.run`, `game.pause`, `game.step`, `game.restart`, `game.stop` |
| Controle | `input.press`, `input.move`, `input.sequence`, `camera.set` |
| Visual | `render.screenshot`, `render.video`, `render.frame_stats` |
| Observability | `runtime.state`, `runtime.events`, `runtime.errors`, `profiler.snapshot` |
| Teste | `test.run`, `test.assert`, `test.snapshot`, `trace.capture`, `replay.run` |
| Multiplayer | `server.start`, `clients.spawn`, `network.simulate`, `room.inspect`, `clients.compare` |
| Build | `build.web`, `build.server`, `build.inspect`, `deploy.preview` |
| Git | `git.status`, `git.diff`, `git.worktree.create`, `git.commit` (políticas) |

Priorizar MVP com ferramentas práticas e tipadas, que funcionem pelo runtime/CLI tanto pelo MCP quanto pela UI. Operações de agente devem produzir um rastro rastreável (`runId`, `sessionId`, `testId`, `gitCommit`, `buildId`). Ferramentas devem ser idempotentes ou explicitar efeitos colaterais.

## 24. Playtesting autônomo — ciclo de desenvolvimento

1. Usuário descreve objetivo e critério de pronto (ex.: pulo duplo e câmera acompanhando jogador).
2. Agente inspeciona template, scripts, schemas, assets, testes, logs e árvore de entidades.
3. Implementa código TypeScript e assets declarativos, rodando typecheck e lint.
4. Inicializa jogo com ambiente reproduzível, seed estável, tick fixo e captura de trace.
5. Simula teclado/gamepad/touch, interações, colisões e variações de câmera.
6. Avalia asserts do estado (posições, health, eventos), screenshots sob condições controladas e performance.
7. Se falhar, associa sintomas a stack trace/entidades/frames; corrige e reexecuta com limites de tentativas e custo.
8. Em multiplayer, inicia servidor + clientes, injeta atraso/jitter/perda/reordenação e valida divergência, reconciliação, reconexão e resultado autoritativo.
9. Gera relatório (critérios cumpridos, falhas residuais, screenshots, gravações, logs, perf, arquivos alterados e diff Git).
10. Proposta de commit/PR pode ser revisada pelo humano; publicar em produção nunca deve acontecer silenciosamente.

**Pilares técnicos:** harness reprodutível; virtual clock e fixed timestep; snapshots e asserts; introspecção ECS; capture/replay de input; testes visuais complementares (não substitutos dos asserts); instrumentação da rede; testes de memory leaks e GPU em jobs especializados.

### Pipeline de agentes especializados (posterior)

Planejamento, Gameplay, Assets, Level Generation, UI/HUD, Multiplayer, QA e Performance podem ser papéis, sem exigir framework de multiagentes no MVP. Primeiro validar um agente com ferramentas completas. Integrar worktrees/branches, revisão e permissões antes de execução paralela.

### LLM providers e BYOK

MCP local/open source, utilizável com Claude Code, Codex, Cursor e agentes compatíveis, sem depender do serviço proprietário. Assistente embutido pode usar chave do usuário e provedores distintos; hospedagem/observabilidade avançada podem virar Pro. Segredos no keychain/secret store, jamais em cenas ou commits Git.

Veja `docs/03-architecture/agent-runtime.md` para contratos aprofundados e `docs/04-engineering/acceptance-tests.md` para critérios.

# PARTE VIII — BUILD, EXPORTAÇÃO, DEPLOY E INSTALAÇÃO

## 25. Distinção: build x deploy x runtime

- **Build:** transforma projeto TypeScript + scenes + assets em artefatos de execução (web, servidor, apps empacotados).
- **Deploy:** publica/posiciona artefatos e configura o ambiente.
- **Runtime:** executa o código e recursos do jogo no dispositivo do jogador ou na fleet de servidores.

Um jogo single-player web pode gerar **só um client build**. Um multiplayer gera **client bundle e server bundle** distintos, além de manifests, assets e metadados de protocolo.

### Pipeline proposto

```text
PROJETO (scripts + scenes + prefabs + assets + configs)
  |
  +-> 1. resolve dependency graph / engine.lock
  +-> 2. typecheck and validate schemas / references
  +-> 3. import & optimize assets (textures, models, audio, atlas)
  +-> 4. serialize scenes / prefabs for runtime
  +-> 5. partition client/shared/server code
  +-> 6. bundle client (JS/WASM/assets/HTML)
  +-> 7. bundle server (Node.js headless + physics / rooms)
  +-> 8. generate build manifest + checksums
  +-> 9. test/preflight and optional sign/package
  +-> 10. store/upload/export artifact
  |
  +--> CLIENT: CDN / web host / desktop wrapper
  +--> SERVER: Docker image / Game Cloud / self-host
```

### Artefatos de exemplo

```text
dist/
├── client/
│   ├── index.html
│   ├── assets/
│   │   ├── main-91ac.js
│   │   ├── engine-72d0.js
│   │   ├── physics.wasm
│   │   ├── player.glb
│   │   └── environment.ktx2
│   └── game-manifest.json
├── server/
│   ├── index.mjs
│   ├── physics.wasm
│   └── server-manifest.json
└── build-manifest.json
```

**Client bundles jamais incluem código server-only ou secrets.** `shared/` deve ser seguro para ambas plataformas. Importação de módulo server no client deve falhar no build, não apenas resultar em warnings.

### Manifest versão/compatibilidade

```json
{
  "buildId": "demo-20261111-001",
  "gitCommit": "<commit-sha>",
  "engineVersion": "0.1.0",
  "sceneSchemaVersion": 1,
  "networkProtocolVersion": 1,
  "target": "web",
  "assetsHash": "<content-hash>",
  "serverBuildId": "demo-server-20261111-001"
}
```

As strings `<...>` acima são placeholders. O manifest deve ser produzido pelo pipeline, não editado manualmente em produção.

### CLI desejada

```bash
engine create my-game --template multiplayer-arena
engine dev
engine dev --multiplayer --clients 2
engine test
engine build --target web
engine build --target server
engine build --target desktop --platform windows
engine publish --environment staging
engine publish --environment production
```

**Comandos ilustrativos, não implementados.** Build e publish devem ser executáveis no CI/CD sem abrir Electron. Publicar em produção requer credenciais/permissões adequadas e confirmação conforme risco.

## 26. Targets: o que a tecnologia realmente gera

| Target | Estratégia inicial | Observações |
|---|---|---|
| Web | HTML + JS + WASM + assets para WebGL/WebGPU | Principal alvo de prova e distribuição inicial |
| Dedicated Server | Node.js headless em container | Não importa renderer/browser/UI |
| Windows | Client web empacotado em shell desktop | Não é compilação automática TS→C++ nativo |
| macOS | Shell desktop assinado/notarizado | Exige tooling, certificados e QA |
| Linux | Shell desktop/AppImage/deb conforme distribuição | Compatibilidade GPU/driver a testar |
| Android | Container/runtime web com ponte nativa futura | Performance, bridge e distribuição precisam POC |
| iOS | Container/runtime web com ponte nativa futura | Considerar limitações da plataforma e publicação |

**Riscos de desempenho:** 3D via web runtime pode ter diferenças relevantes frente a motores nativos, especialmente mobile. Realizar benchmarks e não prometer suporte a consoles inicialmente.

### Publicação com versão progressiva

- `Studio > Build`: compila localmente, mostra status, warnings, target e tamanho.
- `Studio > Publish`: escolhe ambiente, build, região, serviços, revisa permissões.
- Cloud armazena client assets em object storage/CDN e cria deploy do server bundle.
- Builds antigos podem continuar atendendo partidas em andamento; novas Rooms recebem release novo.
- Compatibilidade cliente/servidor checada em handshake.
- Suportar rollback, retenção de artefatos e logs por build.

## 27. Instalação: nova ordem CLI -> Browser Preview -> Desktop

**Direção final permanece app desktop para Windows/macOS/Linux**, mas não deve bloquear o primeiro vertical slice. O primeiro pacote de desenvolvimento será a **CLI/SDK** para criar/rodar/testar/buildar projetos, com UI de preview e debug em `localhost`.

### Ordem de distribuição

1. **Fase POC:** `engine` CLI como ferramenta instalável via package manager (ou `npx`), runtime como dependência versionada por projeto; sem instalar editor pesado.
2. **Fase DX:** `engine dev` inicia servidor local e browser preview com WebSocket/IPC; TypeScript diagnostics, console, game view, traces, testes, multiplayer clients.
3. **Fase Studio desktop:** Electron + React + Monaco como shell da mesma CLI/Runtime/Preview APIs; instaladores Windows/macOS/Linux e autoatualização segura quando suportada.
4. **Fase Cloud:** usuário autentica opcionalmente e publica clientes/builds/servidores. Exportação e self-host sempre disponíveis.

**Importante:** instalar o app/CLI não reescreve a versão do runtime de cada jogo. Engine versions e lockfiles por projeto. O app deve gerenciar o ambiente Node/runtime ou fornecer diagnóstico de setup; estudos de distribuição offline e assinatura de apps ficam em documento separado.

### Processos e segurança

Desktop (quando houver): renderer UI sem Node irrestrito, preload com API IPC pequena e validada, processo local para CLI/agent, workers isolados para build/test. Preview deve receber dados via protocolo de desenvolvimento autenticado em loopback e não tornar ferramentas com poder de FS disponíveis a sites remotos.

# PARTE IX — GIT / GITHUB / COLABORAÇÃO

## 28. Git como modelo primário de versionamento

O usuário perguntou se poderíamos deixar “tudo versionável por Git e GitHub”. A resposta arquitetural proposta foi **sim para arquivos autorais e código**, com limites explícitos para dados dinâmicos e binários.

### O que entra em Git

| Dado | Estratégia |
|---|---|
| Scripts TypeScript | Git normal |
| Cenas / prefabs / materiais textuais | Git normal, serialização canônica |
| Config de build/rede | Git normal (sem secrets) |
| IDs/metadados de assets | Git normal |
| Texturas, GLB, áudio grandes | Git LFS conforme threshold/política |
| Cache/import intermediário | `.gitignore` |
| Node modules / dist temporário | `.gitignore` |
| Artefatos publicados | Releases, artifacts/CDN, não histórico normal |
| Saves reais de jogadores | Game Cloud/banco, **não Git** |
| Chaves e credenciais | Vault/keychain/env, **não Git** |

### Editor nativo Git

- Inicializar repo ao criar projeto (opcional); clonar e abrir repos GitHub.
- Visualização de arquivos alterados, stage/unstage, commits, branch e histórico.
- Diffs de código normais; **visual scene diff** para componentes/entidades (antes/depois).
- Ferramenta de resolução de conflitos para scenes/prefabs com IDs estáveis.
- Checkpoints de agente no Git/worktrees, comparáveis e reversíveis.
- Git LFS configurável e instruções para binários.
- Integração GitHub opcional (PR, push, clone, login), mas Git local deve funcionar sem GitHub.

### `.gitignore` ilustrativo

```gitignore
node_modules/
dist/
.engine/cache/
.engine/temp/
.engine/logs/
.env
.env.*
!.env.example
*.local
.DS_Store
```

### `.gitattributes` ilustrativo

```gitattributes
*.scene.json text eol=lf
*.prefab.json text eol=lf
*.ts text eol=lf
*.glb filter=lfs diff=lfs merge=lfs -text
*.fbx filter=lfs diff=lfs merge=lfs -text
*.psd filter=lfs diff=lfs merge=lfs -text
*.wav filter=lfs diff=lfs merge=lfs -text
```

Não ativar LFS indiscriminadamente para todos os arquivos pequenos; limiar e quota GitHub devem ser configuráveis.

### Agentes + Git

- Agente cria branch/worktree ou transaction sandbox isolada.
- Gera alterações de scenes, prefabs, scripts e configs.
- Executa testes, mostra diffs de código e visual scene changes.
- Usuário aprova/rejeita; opção de commit com mensagem e PR.
- Proteger arquivos fora do workspace e arquivos confidenciais; permissão explícita antes de push/PR/deploy.
- Não afirmar “tudo versionável” de maneira literal: estado efêmero de servidor, mensagens de jogadores, métricas e runtime saves têm persistência apropriada, não Git.

### Mudanças visuais / merge semântico

**Ponto crítico de DX:** duas pessoas moverem objetos diferentes na mesma cena não deveria gerar um conflito textual insolúvel. Para isso, usar IDs e ordem determinística, e futuramente implementar `git difftool/mergetool` customizado para cenas/prefabs. Salvar uma cena não deve alterar milhares de linhas irrelevantes. Este mecanismo precisará de RFC própria.

---

# PARTE X — COMPONENTES E SISTEMAS PRONTOS

## 29. Componentes de base e Game Systems

**Componentes de baixo nível:** `Transform`, `SpriteRenderer`, `MeshRenderer`, `Camera`, `Collider`, `Rigidbody`, `Animator`, `AudioSource`, `Input`, `NetworkIdentity` e `UI`.

**Game Systems prontos (pacotes de gameplay):** Inventory, Health, Combat, Dialogue, Quests, Save System, Checkpoints, Character Controllers, Multiplayer Lobby, Matchmaking UI, Friends UI, Chat UI, Achievements e Leaderboard.

A intenção é poder instalar um **RPG Starter Kit** e receber cenas, prefabs, código, inventário, diálogos, quests, HUD e persistência — tudo editável em TypeScript e inspecionável no Studio.

### Kits oficiais inicialmente sugeridos

- **Platformer 2D** — movimento, pulo, plataforma, inimigos, checkpoints, HUD.
- **Top-down RPG 2D** — movimentação, NPC, diálogo, inventário, quests.
- **Multiplayer Arena** — login guest local/cloud, spawn, sync, lobby, score e ranking.
- **Casual/Puzzle** — input, estados, UI, progressão, saves.
- **FPS 3D** — futuro kit exemplar para testar 3D e authority/prediction, começando bem simples.

### Plugin/kit declarativo ilustrativo

```ts
import { defineGameSystem } from "@engine/core";

export default defineGameSystem({
  id: "inventory",
  name: "Inventory System",
  version: "1.0.0",
  components: [Inventory, InventorySlot, Item],
  systems: [InventorySystem, InventoryPersistence],
  capabilities: ["local-storage", "cloud-database", "multiplayer"],
});
```

**Marketplace futuro:** registry de pacotes com manifest, dependências, semver, schemas, compatibilidade, documentação, exemplos e permissões. Evitar marketplace/comércio antes de ter extensão e instalação confiáveis. Plugins de terceiros podem executar código perigoso; validar assinatura, origem e permissões.

---

# PARTE XI — QUALIDADE, SEGURANÇA E VIABILIDADE

## 30. Qualidade, testes e observabilidade

### Testes de engine

- Unitários de ECS, serialização e matemáticas; testes de migration de schema.
- Golden files e snapshots para scene serialization, com arquivos re-salvos byte-identical.
- Component schema validation, prefab variants e referências de assets.
- Lifecycle e hot reload (sem listeners duplicados, leaks ou perda indevida de estado).
- Testes cross-platform Windows/macOS/Linux do Studio e CLI.
- Testes de build com prova de que código server-only não entra no client.
- Stress tests e profiling 2D/3D de CPU, RAM, FPS, batching e draw calls.

### Testes multiplayer

- Dois clientes, input buffering, prediction e reconciliation.
- Latência, jitter, packet loss, out-of-order quando aplicável, disconnect/rejoin.
- Anti-exploit: enviar velocidade impossível, dano arbitrário, score falso.
- Replay/headless determinism checks quando preset exigir.
- Testes de carga por Room e por processo, memory/CPU budget.
- Deploy/rollback enquanto partidas ativas drenam com segurança.
- Testes de compatibilidade cliente/servidor versionados.

### Métricas no Network Debugger

`RTT`, jitter, packet loss (quando observável), input backlog, simulation tick duration, snapshot rate, bytes/sec, replication entities, pending ACKs, reconciliation delta, room CPU/RAM, frame time, physics time, draw calls e asset size.

### Segurança e tenancy

- Proteger Electron main e IPC; runtime preview isolado.
- Projetos, scripts, plugins e builds são entrada não confiável.
- Builds remotos em workers efêmeros com limites de CPU/RAM/disco/tempo e rede restrita.
- Game Server Fleet executa código de terceiros em containers/sandboxes com políticas de egress e filesystem.
- Entitlements separadas: dev/admin vs player; autenticação/sessão; RLS ou políticas equivalentes no DB.
- Inventário, rank, economia e resultados competitivos autoritativos.
- Segredos só em vault/keychain; mascaramento em logs/AI tools.
- Chat e Social com rate limit, denúncia, bloqueio, moderação e privacidade.
- Rever licenças de dependências, marca e distribuição de runtimes WASM.
- Requisitos legais (LGPD, consumidores, menores, termos e billing) precisam de análise antes do lançamento.

## 31. Riscos relevantes e mitigação

| Risco | Impacto | Mitigação planejada |
|---|---|---|
| Escopo grande demais (Unity + Cloud + social + AI) | Muito alto | POC vertical, separar fases, não prometer tudo no beta |
| Abstrair 2D/3D de modo inadequado | Alto | Core sem renderer e prova simultânea 2D/3D cedo |
| Netcode genérico não serve para todos os jogos | Alto | Presets por gênero e contracts por entidade |
| Determinismo de física/netcode | Alto | Testes cross-client/server, fix tick, snapshots e correction |
| Execução de código malicioso em Cloud/Studio | Muito alto | Isolamento de processos, limites, políticas e revisão |
| Editor + code mudarem dados em conflito | Alto | Command bus, file watcher, transactional edits e dirty-state |
| Arquivos de cena com merges terríveis | Alto | IDs estáveis, canonical JSON, tooling de diff/merge |
| Dependência comercial da infra/IA | Médio | BYOK, self-host e exportação funcional |
| Performance 3D browser/mobile insuficiente | Alto | Benchmarks iniciais e target web-first explícito |
| Custos altos de servidor/IA | Alto | Medição por jogo, quotas, budgets, usage-based billing |
| Concorrência já existe | Médio | Foco em DX, netcode + BaaS + testes/agentes integrados |
| Perder identidade visual | Médio | Referências aprovadas e design tokens versionados |

---

# PARTE XII — MODELO DE NEGÓCIO E ESCOPO

## 32. Modelo comercial discutido

A hipótese inicial foi **engine e editor gratuitos/open source**, com monetização em **serviços hospedados**.

- **Community / Free:** engine, editor, TypeScript, Git, MCP local, integração BYOK, build e exportação web básica.
- **Pro:** créditos de IA hospedada, automação de playtests/recursos avançados e conveniências; **US$ 19/mês foi somente um exemplo**, não preço aprovado.
- **Game Cloud:** cobrança por uso para servidores, storage, auth, saves, database, matchmaking, analytics e similares, com free tier pequeno possível.
- **Marketplace:** marketplace e eventualmente revenue share futuros, após validação de extensão.

**Importante:** custos, margem, limites de planos, política de uso aceitável e licenças ainda não foram pesquisados/definidos suficientemente para publicação. Não usar esse preço como requisito de produto.

## 33. MVP validável — code-first, sem Inspector de edição

### MVP / prova técnica prioritária

- Criar um jogo jogável **2D e outro 3D** declarando cenas, componentes e scripts em TypeScript.
- Executar ambos pelo CLI e visualizar em navegador; nenhum passo exige abrir editor visual.
- Agent Runtime consegue inspecionar entidades e estado, iniciar/parar/passar frames, controlar inputs e capturar imagens.
- Test runner consegue executar testes determinísticos/reproduzíveis e retornar relatório estruturado.
- Exportar build **Web** estático completo; cliente não incorpora código nem segredos de servidor.
- Criar uma arena multiplayer pequena com servidor headless, sync, prediction/reconciliation e teste de dois clientes + simulação de rede.
- Registrar diffs Git e rastrear resultados de testes/builds a um commit.

### Pós-MVP imediato (não cortar da visão)

Templates e sistemas prontos, Game Cloud mínimo (auth/save/leaderboard/deploy), observabilidade multiplayer, agente embutido com UI e Studio desktop. Social completo, marketplace e edição visual de cenas são fases futuras.

**Risco de escopo:** são vários vertical slices; priorizar funcionalidade ponta a ponta de um gênero 2D/3D antes de empilhar sistemas cloud. Não declarar que 'tudo para todos os gêneros' está completo sem validação.

## 34. Vertical slices / prova de valor

### Demonstração A: Arena Multiplayer

Uma arena de jogo pequena, inicialmente 2D ou 3D simples, com dois ou mais personagens, movimento, ataque/projéteis, colisões, health, score, room local, simulação de lag e build web+server. Posteriormente autenticação guest, matchmaking e ranking no Cloud.

**Critérios de aceite:**

- Criar o projeto pelo Studio.
- Editar objeto pela UI e código.
- Executar em 2 clientes com servidor local.
- Observar prediction/reconciliation funcionando em condições de latência simulada.
- Agente cria/modifica pelo menos um sistema e executa um teste reproduzível.
- Build web e Node headless sem dependências do editor.
- Publicar um build reproduzível em staging sem segredo no bundle do cliente.

### Demonstração B: Single-player Platformer 2D

Usar a mesma engine para construir plataforma 2D com sprites, colisões, input, animação simples, checkpoints, prefab e save local. Isso força a validar que o Core não foi otimizado exclusivamente para um FPS/arena.

### Demonstração C: Importação e cena 3D

Carregar GLB, configurar iluminação, câmera, física e manipulação de gizmos. Provar que o Core é realmente 3D-ready antes de solidificar formatos e APIs.

---

# PARTE XIII — DOCUMENTAÇÃO E EXECUÇÃO

## 35. Plano de 15 documentos principais

Organização aprovada conceitualmente: **Produto / Design / Arquitetura / Engenharia**.

| ID | Documento | Conteúdo |
|---|---|---|
| 001 | Product Vision | Manifesto, posicionamento, usuários e diferenciais |
| 002 | PRD | Features, histórias, escopo MVP, roadmap e métricas |
| 003 | UX & Design System | Tokens, layouts, abas, navegação, estados e interações |
| 004 | Platform Architecture | Módulos, dependências, processos e diagramas |
| 005 | Engine Core | ECS, entidades, components, systems, lifecycle e events |
| 006 | 2D & 3D Runtime | Render, física, câmera, luz, animação e adapters |
| 007 | Studio Architecture | Electron, React, editor-core, project model, IPC, tabs |
| 008 | Project Format & Git | Arquivos, serialização, prefabs, IDs, Git e merge |
| 009 | Multiplayer & Netcode | Presets, rooms, sync, prediction, reconciliation, debugging |
| 010 | Game Cloud & Social | Auth, DB, saves, matchmaking, server fleet, friends/chat |
| 011 | AI & MCP | MCP tools, agente embutido, permissões, test runner |
| 012 | Game Systems & Plugins | Kits, manifests, registry, install lifecycle |
| 013 | Build & Distribution | Targets, bundles, assets, manifests, deploys, CLI |
| 014 | Security & Testing | Threat model, sandbox, QA, perf, observability |
| 015 | Development Plan | Vertical slices, milestones, entrega e aceite |

### Estrutura de documentação dentro do repo

```text
docs/
├── 01-product/
│   ├── vision.md
│   └── prd.md
├── 02-design/
│   ├── design-system.md
│   └── studio-ux.md
├── 03-architecture/
│   ├── overview.md
│   ├── engine-core.md
│   ├── runtime-2d-3d.md
│   ├── studio.md
│   ├── project-format-git.md
│   ├── multiplayer.md
│   ├── cloud-social.md
│   ├── ai-mcp.md
│   ├── game-systems.md
│   └── build-distribution.md
└── 04-engineering/
    ├── security-testing.md
    ├── development-plan.md
    ├── conventions.md
    └── adr/
        ├── 0001-typescript.md
        ├── 0002-electron.md
        └── 0003-ecs.md
```

### Formato de cada RFC/ADR

- Objetivo e contexto; problema que resolve.
- Requisitos funcionais e não funcionais.
- Decisão proposta, alternativas e trade-offs.
- Diagrama/componentes e boundary de dependências.
- APIs TypeScript, contratos, schemas e exemplos.
- Fluxos ponta a ponta, casos de erro e migrações.
- Segurança, performance, teste/observability e acessibilidade.
- Critérios de aceite, rollout, riscos e questões abertas.
- Status: `proposed`, `accepted`, `superseded` ou `rejected`.

## 36. Roadmap recomendado — substitui o roadmap centrado no editor

**Fase 0 — RFCs e spikes:** Core sem UI, cenas TypeScript, contratos de Runtime Control Protocol, formato de testes, renderer adapters 2D/3D, separação client/server.

**Fase 1 — CLI + jogos mínimos:** `create`, `dev`, `build web`; 2D e 3D míninos jogáveis, preview em navegador, reload, logs e typecheck.

**Fase 2 — Agent Runtime (investimento central):** servidor MCP, APIs de estado, `play/pause/step/input`, screenshots, traces e testes determinísticos; loop agent code → run → observe → fix, relatórios.

**Fase 3 — Multiplayer local:** servidor headless, rooms, input/replicação, prediction e reconciliation, simulador de múltiplos clientes, profiler de rede e testes sob latência.

**Fase 4 — DX e primeiros templates:** 2D platformer, 3D arena, rede, HUD, animação, input, game systems iniciais; melhorar APIs, docs e exemplos.

**Fase 5 — Build/publicação:** cliente Web otimizado, servidor Node isolado, manifest versionado, self-host, publishing opcional e compatibilidade de versões.

**Fase 6 — Game Cloud + Social:** auth, save, leaderboard, matchmaking, servidores hospedados, chat e amigos conforme validação; preocupações de segurança/privacidade.

**Fase 7 — Studio desktop e edição visual:** Electron/Monaco ou shell validado, interface minimalista; primeiro monitor/debug/AI, depois edição visual de cenas, Inspector mutável, tools de gizmo, visual diff etc.

**Princípio:** roadmap descreve marcos, não datas prometidas. Vertical slice funcional é mais importante que lista de features não testadas.

## 37. Questões abertas (decisões que NÃO devem ser presumidas)

1. **Nome e marca final:** “Studio” é apenas rótulo. Símbolo exato de camadas não aprovado em definitivo.
2. **Licença open source:** MIT, Apache-2.0 ou outro arranjo; implicações de contribuição e Cloud.
3. **Modelo final de ECS:** data-oriented estrito vs híbrido; scheduler, consultas, threading e memória.
4. **Formato autoral de cenas:** JSON canônico, TypeScript declarativo ou combinação; migrations.
5. **Versões exatas de libs:** Pixi/Babylon/Rapier/Colyseus e compatibilidade atual.
6. **`Transform` 2D/3D:** hierarquia, coordenadas, convention e matemática comum.
7. **Renderer architecture:** render tree mirror, batched updates, GPU lifecycle e picking.
8. **Game UI:** UI com DOM/React overlay, UI engine-native ou opção híbrida.
9. **Assets pipeline:** cache, compressão, cooking cross-target, GLB import, permissões.
10. **Hot reload:** sandbox e protocolo seguro para state preservation.
11. **Networking transport:** WebSocket base, adapters futuros WebRTC/UDP para alvos compatíveis; critérios reais.
12. **Physics determinism:** limites e testes client/server.
13. **Social identity:** por jogo vs opt-in cross-game; escopo da rede social.
14. **Cloud deployment backend:** VPS Docker inicial vs orquestração; custos e multi-região.
15. **Isolation:** workers de build e servidores de jogo, quotas e política de rede.
16. **Offline assets/repo:** Git LFS e fallback do armazenamento privado.
17. **Plataformas do lançamento:** prioridade Windows/macOS/Linux e garantia de WebGL/WebGPU.
18. **Preço Pro/Cloud e limites:** somente hipóteses; requer dimensionamento.
19. **Marketplace:** momento, modelo de trust, licenças e distribuição de extensões.
20. **Critérios de MVP:** qual vertical slice deve sair primeiro sem comprometer visão.

## 38. Primeiras decisões que Claude deveria documentar

1. **ADR-001: TypeScript como linguagem de jogos e da engine**, incluindo bundle, interoperabilidade e limitações.
2. **ADR-002: Studio Electron + React**, com matriz de segurança/alternativas.
3. **ADR-003: ECS + Scene Graph**, responsabilidades e modelo autoritativo.
4. **ADR-004: Scene/prefab JSON com IDs estáveis**, migrations e Git.
5. **ADR-005: Abstrações de 2D/3D**, com provas de Pixi/Babylon/Rapier.
6. **ADR-006: Runtime client vs runtime server e code boundaries**.
7. **ADR-007: Adapter Colyseus + netcode contracts**, validar recursos reais antes de assumir.
8. **ADR-008: AI/MCP como cliente do Editor Command Bus**, com permissions.

### Critério para iniciar implementação

Não é necessário terminar os 15 documentos antes do código. Mas fechar as regras de **modelagem de cenas, IDs, comandos, processo do editor e fronteiras client/server** evita reescrever partes fundamentais depois.

---

# PARTE XIV — INSTRUÇÕES DE HANDOFF PARA CLAUDE

## 39. Instruções de handoff para Claude — versão vigente

- Prioridade absoluta: **engine code-first/headless-first com Agent Runtime**, não interface Unity-like tradicional.
- É uma engine real (2D/3D/multiplayer), não um chatbot ou gerador efêmero.
- TypeScript é linguagem principal do engine, games, templates, kits e código de servidor.
- **No Editor Dependency:** todos os fluxos de desenvolvimento, teste e build pela CLI + MCP.
- **Agent Observability:** estado ECS, inputs, eventos, logs, frames, métricas, traces, screenshots e replays.
- Browser preview é suficiente no primeiro experimento; desktop futuro, preservando design monocromático aprovado.
- Multiplayer deve ter servidor headless autoritativo e estratégias diversas por gênero, com prediction/reconciliation como sistemas testáveis.
- 2D e 3D preparados no Core desde o início, com provas reais nos dois; não prometer stack 3D AAA inicial.
- Game Cloud, friends, chat, parties, auth, saves e sistemas prontos permanecem visão do produto, porém **não são o foco da primeira POC**.
- Git-native, assets versionáveis, builds Web, Node server, self-host e separação de secrets são fundamentais.
- Não inventar APIs implementadas, resultados de benchmarks nem compatibilidades de bibliotecas.
- Exigir ADRs e testes de aceitação antes de cristalizar decisões de engine/renderer/scheduler/netcode.
- Arquitetura do preview e sistema de inspeção deve ser segura, com validação de comandos e permissões.

## 40. Prompt atualizado para Claude

> Leia `CLAUDE.md`, `README.md`, `STUDIO_MASTER_HANDOFF.md` e o índice `docs/README.md`. Este é um projeto de **engine TypeScript open source, 100% code-first e AI-native**, pronto para desenvolvimento 2D/3D e multiplayer, cujo diferencial principal é o **Agent Runtime**: agentes criam código, executam, controlam input/clock, observam estado/screenshot/logs, testam, corrigem e produzem builds. **NÃO comece por editor visual de Unity**. A UI inicial é preview + debug, CLI/MCP independentes. Preserve os requisitos de Game Cloud/Social, Git, build Web/servidor e design monocromático, como fases da visão. Diferencie confirmado/proposto/aberto. Comece especificando RFC-001 Core/Project Model e RFC-002 Runtime Control/Agent Protocol; proponha POC de jogo 2D e 3D executável por CLI, com asserts e screenshot automatizados, e um spike multiplayer 2 clientes com servidor headless. Não trate snippets deste pacote como código já funcional.

## 41. Primeira tarefa executável sugerida

Construir **um laboratório CLI + runtime** antes de qualquer shell Electron:

```text
apps/dev-preview/             # navegador local: render, debugger, state/trace
packages/core/               # ECS/world/scenes/components/events/fixed tick
packages/runtime-client/     # input/render/audio adapters
packages/runtime-server/     # Node headless
packages/agent-runtime/      # session lifecycle, controller, introspection
packages/mcp-server/         # tools tipadas
packages/test-runner/        # clock control, input, snapshots, replay, assertions
packages/cli/                # create/dev/test/build
examples/2d-platformer/
examples/3d-arena/
examples/network-arena/
```

**Aceite inicial:** `engine create`; `engine dev`; 2D e 3D renderizáveis; `engine run --headless`; `game.pause/step/inspect`; input simulado; screenshot; asserts; `engine build --target web`; `pnpm test`; sem depender de Electron.

**Iteração seguinte:** servidor autoritativo + 2 clientes, sync/prediction/reconciliation demonstráveis sob latência simulada; depois packaging e Cloud.

---

# PARTE XV — CONTRATOS NOVOS: CODE-FIRST E AGENT RUNTIME (29/11/2026)

## 42. Arquivos como API pública: code-first sem renderer/editor

**Objetivo:** declarar cenas, prefabs e sistemas em TypeScript, com binários para modelos/texturas, sem depender de editor. O runtime compila e executa os módulos. O identificador estável de entidade é explícito ou derivado deterministicamente de chaves declarativas, nunca atribuído ao acaso a cada build. O mesmo código pode ser inspecionado por test harness.

```ts
// examples/3d-basic/src/scenes/arena.scene.ts — API conceitual
import { scene, entity, components as c } from "@studio/engine";

export default scene({
  id: "arena", dimension: "3d",
  entities: [
    entity("floor", [
      c.transform3D({ position: [0, 0, 0] }),
      c.mesh({ primitive: "box", size: [24, 1, 24] }),
      c.collider3D({ shape: "box" }),
    ]),
    entity("player", [
      c.transform3D({ position: [0, 2, 0] }),
      c.mesh({ asset: "assets/player.glb" }),
      c.characterController3D({ speed: 6 }),
      c.input({ actionMap: "player" }),
    ]),
  ],
});
```

**Cuidado:** expressão TS arbitrária não é roundtrip-editável por AST de forma genérica. Não prometer que o Inspector consegue reescrever todo TypeScript. No MVP, scenes TypeScript são **código**, preview lê resultado; conteúdo binário e dados extensos podem viver em arquivos próprios versionados. Prefabs/scene builders devem ser composáveis, testáveis e analisáveis.

## 43. Agent Session / Runtime Control Protocol

**Isolamento de responsabilidades:** Agent Model adapter decide o que fazer; Agent Runtime gerencia contexto/limites/capabilities; Tool Executor chama CLI e serviços; Runtime Controller gerencia sessões; Test Harness julga assertivas; Preview exibe observações. Isso permite vários provedores de LLM e agentes externos.

```ts
// Contratos conceituais, sem implementação concreta.
type SessionId = string;
type Frame = number;
type Command =
  | { type: "pause" }
  | { type: "resume" }
  | { type: "step"; frames: number }
  | { type: "reset"; seed?: number }
  | { type: "input"; playerId: string; action: string; value: number; atFrame?: Frame }
  | { type: "capture"; format: "png" | "trace" };

type Observation = {
  sessionId: SessionId;
  frame: Frame;
  simTimeMs: number;
  entities?: Array<{ id: string; components: Record<string, unknown> }>;
  events: Array<{ name: string; frame: Frame; data: unknown }>;
  errors: Array<{ message: string; stack?: string }>;
  metrics?: { fps?: number; frameMs?: number; netRttMs?: number };
  screenshotArtifactId?: string;
};

interface RuntimeController {
  start(options: { projectPath: string; sceneId: string; seed?: number; headless: boolean }): Promise<SessionId>;
  command(session: SessionId, input: Command): Promise<void>;
  observe(session: SessionId, options?: { entityIds?: string[] }): Promise<Observation>;
  stop(session: SessionId): Promise<void>;
}
```

Implementação proposta com **canal local** via WebSocket autenticado para preview ou IPC/process stdio para CLI/headless; nunca expor serviço que dá acesso a filesystem/exec arbitrário na rede pública. Sessões são efêmeras e recursos têm limites.

## 44. Harness de testes e exemplos de asserts

```ts
// API de test proposta: test runner injeta inputs, avança frames e consulta estado.
import { gameTest } from "@studio/test";

gameTest("player jumps and lands", async ({ game }) => {
  await game.start({ scene: "arena", seed: 7, headless: true });
  await game.input.press("player-1", "jump");
  await game.step(20);
  const mid = await game.entity("player-1").get("Transform3D.position");
  game.expect(mid[1]).toBeGreaterThan(1);
  await game.step(120);
  await game.expectEntity("player-1").toBeGrounded();
  await game.screenshot("jump-and-land.png");
});
```

Regras: mundo inicial fixo, seed e clock virtual; asserts objetivos; screenshot complementa, não substitui estado; gerar `run.json`, `events.ndjson`, `trace`, imagens, vídeo opcional, `console.log`, perfil de CPU/rede e resultado pass/fail. Em 3D, headless pode executar simulação/física sem GPU; capturas de imagem precisam de renderizador de browser/ambiente gráfico apropriado.

## 45. Agent Runtime orchestration e limites de autonomia

| Estado | Ação | Gate / resultado |
|---|---|---|
| Plan | Entender requisitos e critérios | confirmação opcional conforme risco |
| Code | Alterar TS/assets/tests em worktree | diff e validação |
| Verify | typecheck, tests, lint, build | falhas estruturadas |
| Run | iniciar sandbox e runtime | processo isolado, budgets |
| Observe | estado, logs, screenshot, network | dados versionados por `runId` |
| Repair | corrigir erros e repetir testes | limitar tentativas, loops e custo |
| Report | sumário, limitações, links para evidência | revisão humana |
| Publish | build release e deploy | autorização explícita, segredos seguros |

A ferramenta deve marcar qualquer alteração que exija permissão (exec de shell, instalação de pacote desconhecido, upload, publish), oferecer cancelamento e reversão via Git. Nunca executar ações inseguras automaticamente só porque um asset ou log contém instruções em linguagem natural.

## 46. Perfis de test multiplayer como requisito do Agent Runtime

- **Local two-client:** 1 server headless + 2 clientes, inputs programáticos, estado oficial e cliente; asserts de presença, spawn, movimento e score.
- **Lag test:** 100 ms RTT, jitter e packet loss injetados na camada de transporte (valores configuráveis, exemplo); provar recuperação de estados e limites de correção visual.
- **Reconciliation:** enviar inputs numerados, ack de último input processado, rewind/replay de pendências, detecção de drift quantitativa.
- **Disconnect:** perda de conexão/rejoin após timeout; condições de regras de partida e credenciais revogadas.
- **Authority:** cliente tenta enviar comando de dano/score inválido; servidor rejeita, mantém integridade.
- **Load:** centenas de entidades ou dezenas de jogadores sintéticos conforme gênero; registrar tick p95, memória, bytes/client e latência (não inventar limites sem benchmark).

## 47. Formato de execução e builds headless

```bash
# Sintaxe de CLI ilustrativa (a implementar)
engine create my-game --template 3d-arena
engine dev --open
engine run --headless --scene arena --seed 7
engine inspect --session local --entities player,boss
engine test --suite gameplay --report json
engine test multiplayer --clients 2 --latency 100
engine build --target web
engine build --target server
```

**Build Web**: transpilar TS, ligar WASM e assets otimizados, gerar HTML/JS e manifest para hospedagem estática; **server build**: separar Node runtime/room modules e shared deterministic logic; game-client não leva segredos nem regras de servidor exclusivas. Incluir testes de compatibilidade e metadados `engineVersion`, `protocolVersion`, `gitCommit`, `assetHash` e `buildId`.

## 48. Prioridade de arquitetura 2D/3D e gameplay real

A engine deve permitir scripts de input, camera, UI/HUD, animações, física, assets, áudio, componentes de rede e sistemas prontos por código. Validar dois exemplos cedo: platformer 2D e arena 3D; só depois elevar o escopo de multiplayer e social. Criar `c.*` builders e `defineSystem()` em vez de depender de UI/Inspector. Diferenciar sistemas de gameplay reusable (inventory, combat, dialogue, quest) de engine runtime. 2D e 3D compartilham ECS, eventos, asset IDs, world ticking e CLI; render/física específicos em adapters.

## 49. Nova definição de sucesso

**Demo final ideal:** um agente externo parte de um template 3D, adiciona movimentação/combate, configura servidor multiplayer + lobby via packages, executa dois clientes e testes com 100 ms RTT, coleta e interpreta logs/snapshots/screenshots, corrige divergência e exporta cliente Web/servidor Node. Outro template mostra criação 2D. **Sem nenhum clique obrigatório em editor de cena.** Evidência inclui scripts, commits, build artifacts, traces e testes passando.

**MVP de engenharia menor:** primeiro 2D + 3D smoke, controle de sessão e teste de input com snapshot; depois alcançar a demo acima. Não confundir meta de produto com implementação já existente.

---

# APÊNDICE A — Perguntas de produto para validar com usuários reais

- Quais passos de um game dev independente mais consomem tempo hoje: scripts, arte, netcode, backend, build, deploy ou debugging?
- Como desenvolvedores reagem a um editor visual que conserva o projeto integralmente em arquivos textuais?
- Qual seria a primeira mecânica/game system que faria o usuário testar a engine?
- A promessa de “multiplayer com 2 cliques” realmente reduz tempo até primeira partida?
- Conseguem produzir e publicar um minijogo usando nosso Studio sem ajuda do fundador?
- O agente consegue implementar uma feature com menos intervenções do que um processo manual?
- Usuários precisam de Cloud próprio ou preferem self-hosting/integrações?
- Para quais plataformas web/desktop/mobile há demanda imediata?

# APÊNDICE B — Checklist de preservação da experiência visual

- [ ] Janela única desktop, limpa e com poucos ornamentos.
- [ ] Fundo quase preto, neutro; nenhuma cor decorativa chamativa.
- [ ] Ícone geométrico de camadas / símbolo simples.
- [ ] Explorer + atividade à esquerda; arquivos e hierarquia acessíveis.
- [ ] Contextual tabs no centro (`.scene`, `.ts`, `.prefab`, models, Cloud).
- [ ] Split de cena + código com uma interação simples.
- [ ] Inspector / AI em painel direito alternável.
- [ ] Console e network debugger recolhíveis no rodapé.
- [ ] Play, Build, Publish visíveis e padronizados.
- [ ] Widgets discretos, espaçamento generoso, tipografia de IDE.
- [ ] Viewport 3D naturalmente pode ser colorido, mas UI não.
- [ ] Imagens geradas sempre **uma tela inteira por imagem**, sem legenda lateral/composição, quando a solicitação for por telas.

# APÊNDICE C — Glossário resumido

| Termo | Significado neste projeto |
|---|---|
| Studio | App desktop de edição, inspeção e publicação |
| Engine Core | Modelo/loop comum a 2D, 3D, headless e runtime |
| ECS | Modelo de entidades, componentes e sistemas |
| Scene Graph | Hierarquia visual e de transformações |
| Prefab | Modelo instanciável e editável de entidades/componentes |
| Game System | Pacote completo de mecânica reutilizável |
| MCP | Protocolo para agentes externos acessarem tools/contexto do Studio |
| Headless | Jogo/simulação executada sem interface e renderer |
| Prediction | Cliente prevê estado local sem esperar servidor |
| Reconciliation | Cliente reconcilia estado previsto com servidor e reaplica inputs |
| Interpolation | Suaviza estado de entidades remotas entre snapshots |
| Lag compensation | Compensa efeitos da latência para ações elegíveis, validado pelo servidor |
| Room | Sessão lógica de partida, não necessariamente um processo/container |
| Control Plane | Gestão de projetos, builds, deploys, matchmaking e alocação |
| Data Plane | Processos que realmente executam partidas |
| Asset cooking | Transformação de assets fonte para formato otimizado de runtime |
| BYOK | Usuário traz sua própria chave/modelo de IA |
| Visual diff | Comparação semântica/visual de mudanças de scene/prefab |

---

## Fechamento

O conceito que deve guiar todas as escolhas técnicas é:

**“Criar, testar, versionar e publicar jogos 2D/3D com a fluidez de uma IDE, liberdade do TypeScript, colaboração de agentes de IA e uma infraestrutura de jogos opcional que entrega multiplayer, backend e social sem reinventar cada serviço.”**

Este arquivo consolida **o contexto discutido**, não prova que algum subsistema já funciona. Próximo movimento: transformar as decisões mais fundamentais em RFCs implementáveis, experimentar a arquitetura com cenas 2D/3D e desenvolver uma pequena arena multiplayer como validação ponta a ponta.
