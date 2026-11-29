---
title: "Studio Engine — Master Handoff"
subtitle: "Visão de produto, design, arquitetura e plano de desenvolvimento"
version: "0.1 — consolidação de conversa"
date: "2026-11-11"
status: "Documento de contexto e propostas; não é uma especificação integralmente aprovada"
language: "pt-BR"
---

# STUDIO ENGINE — MASTER HANDOFF

**Contexto integral para continuidade do planejamento e desenvolvimento no Claude / Claude Code**  
**Data da consolidação:** 11 de novembro de 2026  
**Nome “Studio”:** placeholder visual e operacional; nome final da engine **não definido**.  
**Estado do projeto:** planejamento e prototipação visual. **Nenhum código da engine foi implementado ou validado nesta conversa.**

> **Como usar este documento:** leia a visão e a matriz de decisões antes de escrever código. Os exemplos TypeScript são **APIs conceituais propostas**, não pacotes existentes. Não confunda uma intenção de produto com uma funcionalidade implementada, nem propostas tecnológicas com decisões já homologadas.

## Sumário executivo

Pretende-se criar uma **game engine open source, TypeScript-first, AI-native e IDE-first**, com a sensação de uma **Unity simplificada**, mas fluxo de desenvolvimento inspirado em editores como VS Code / Cursor. O usuário deseja juntar facilidade de uso visual, poder para programadores e infraestrutura pronta para operar jogos. A plataforma inclui: (1) **Studio Desktop** para edição; (2) **Engine Core e runtimes 2D/3D**; (3) **IA embutida e MCP**; (4) **sistemas e componentes de jogo pré-prontos**; (5) **Multiplayer / Netcode completo**; (6) **Game Cloud + Social**; (7) **Build, publicação, versionamento Git e integração GitHub**; e futuramente (8) **marketplace de extensões**.

A tese principal não é “gerar um jogo a partir de um prompt”, mas permitir **criar um jogo de verdade** com controle manual, código, UI visual e agentes, compartilhando a mesma representação do projeto. Além disso, prover recursos server-side típicos de SaaS e jogos: autenticação de jogadores, saves, banco, ranking, matchmaking, lobbies, amigos, chat, parties, analytics, servidores dedicados e deploy.

A arquitetura deve ser **2D/3D-ready desde o primeiro dia**, mas o produto comercial/maduro 3D pode vir depois de um recorte mais enxuto de implementação. O suporte a multiplayer deve ser versátil por gêneros, com **perfis especializados de netcode**, não uma falsa promessa de que um único algoritmo sirva igualmente bem para FPS competitivo, MMORPG, cartas e corrida.

**Direção visual validada pelo usuário:** UI extremamente minimalista e espaçada, **quase monocromática**, ícones discretos, sem estética “gamer” com cores neon. Layout IDE-first, com Explorer/hierarquia à esquerda, tabs contextuais no centro, Inspector ou IA à direita, console inferior. O usuário **aprovou explicitamente a imagem de duas variações** (“Layout 1 — Produção / Foco em cena” e “Layout 2 — Código + Cena / Workflow integrado”) e pediu três imagens **individuais, uma tela por imagem, com exatamente o mesmo padrão**. As referências estão em `assets/` e documentadas adiante.

**Decisão operacional:** disponibilizar um aplicativo desktop para Windows/macOS/Linux, baseado inicialmente em **Electron + React + TypeScript**, com Engine Runtime distribuída em pacotes versionados e **CLI independente**. Projetos funcionam localmente/offline; **Cloud e modelos de IA hospedados são opcionais**. Git deve ser nativo, GitHub uma integração possível, e assets binários grandes suportados por Git LFS.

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

## 2. Manifesto / Product Vision

**Definição curta:** uma plataforma de desenvolvimento de jogos que oferece o poder de uma engine extensível, a fluidez de uma IDE moderna e uma infraestrutura opcional para lançar e operar jogos multiplayer.

**Promessa ao desenvolvedor:** desenvolver a mecânica, a experiência e a arte do jogo sem precisar reconstruir, repetidamente, editor, netcode, autenticação, chat, analytics, deployment e sistemas básicos.

**Não queremos:** um simples wrapper de chatbot, um gerador descartável de jogos, um editor no-code fechado, uma engine dependente dos nossos servidores para funcionar ou um sistema que exija aceitar alterações opacas da IA.

**Princípios de produto:**

- **IDE-first:** programadores se sentem em casa; arquivos, busca, command palette, tabs, terminal e versionamento presentes.
- **Visual + Code:** editar entidades/componentes por interface ou TypeScript, com sincronismo previsível.
- **AI-native:** agentes são participantes de primeira classe, com contexto, APIs, ferramentas, playtest e histórico.
- **Git-native:** projetos são arquivos legíveis e versionáveis; diffs, merges, branches, worktrees e checkpoints.
- **Cloud-optional / offline-first:** criar, rodar e exportar um jogo sem conta paga ou dependência de serviço remoto.
- **Extensível:** componentes/sistemas/plugins criados por terceiros e editáveis pelo desenvolvedor.
- **2D/3D-ready:** Core independente das tecnologias de renderer e física, com adaptadores por dimensão.
- **Servidor de jogo como cidadão de primeira classe:** a mesma linguagem e parte do código podem executar no servidor headless.
- **Builds reproduzíveis:** versões fixas, artefatos rastreáveis e compatibilidade cliente/servidor.
- **Acessível sem esconder capacidade:** feliz caminho simples; escape hatches em código e infraestrutura.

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

## 4. Matriz de decisões — não confundir intenção com implementação

| Tópico | Direção discutida | Status |
|---|---|---|
| Produto | Unity simplificada, IDE-first, IA nativa, TypeScript-first | **Direção confirmada** |
| Código da engine | TypeScript | **Preferência forte** |
| Linguagem pública | TypeScript para scripts de jogos | **Direção confirmada** |
| Modelo open source | Core e Studio abertos; Cloud comercial opcional | **Intenção confirmada; licença pendente** |
| Plataforma do Studio | App desktop | **Direção confirmada** |
| Shell do Studio | Electron + React | **Proposta técnica preferida** |
| UI visual | Minimalista, monocromática e espaçada | **Aprovada conceitualmente** |
| Layout | Explorer esquerda, editor contextual centro, Inspector/IA direita, console baixo | **Aprovado conceitualmente** |
| Marca | Símbolo simples de camadas; nome “Studio” temporário | **Direção visual, não marca final** |
| Core | ECS + Scene Graph | **Proposta prioritária, requer RFC** |
| Renderer 2D | PixiJS | **Proposta** |
| Física 2D e 3D | Rapier 2D/3D | **Proposta** |
| Renderer 3D | Babylon.js | **Proposta** |
| Multiplayer | Abstração própria sobre Colyseus | **Direção arquitetural proposta** |
| Cloud | Control Plane separado de game-server fleet | **Proposta** |
| Dados | PostgreSQL, Redis, S3/R2 | **Proposta** |
| IA | MCP + agente integrado + BYOK | **Direção confirmada; implementação pendente** |
| Git | Todo projeto versionável; Git/GitHub integrados | **Direção confirmada** |
| Formatos | Cenas e prefabs textuais com IDs estáveis | **Proposta prioritária** |
| Build | Cliente web + servidor Node headless, artefatos/versionamento | **Direção arquitetural proposta** |
| Editor de código | Monaco | **Proposta** |
| CLI | Ferramenta independente do Studio | **Direção confirmada** |
| Exportação primeiro alvo | Web; desktop posteriormente; mobile mais tarde | **Priorização proposta** |
| Primeiro demonstrador | Arena multiplayer pequena + cena 2D de validação | **Proposta** |
| Pro | IA hospedada / testes avançados; preço ilustrativo US$ 19/mês | **Hipótese comercial, não definido** |

**Regra para o Claude:** evitar transformar linhas “proposta” em dependências irreversíveis sem registrar um ADR e avaliar trade-offs.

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

## 7. Estrutura geral do Studio

### Regiões da interface

- **Title Bar / top:** símbolo + nome, projeto atual, contextos de navegação, `Play`, `Build`, `Publish`, controles de janela.
- **Activity Bar fina (esquerda):** Explorer, Search, Source Control, Cloud/Services, Extensions, AI quando necessário; tooltips e atalhos.
- **Sidebar esquerda:** árvore de arquivos e, quando conveniente, Scene Hierarchy, recursos/plugins ou Git; painéis redimensionáveis.
- **Workspace central:** múltiplas abas com editor específico para cada tipo de recurso; splits horizontais/verticais, drag-and-drop entre grupos.
- **Sidebar direita:** Inspector contextual ou AI Assistant (não abrir tudo simultaneamente por padrão); controles modulares com collapse.
- **Bottom Panel:** Console, Problems, Terminal, Logs, Build Output, Network Debugger; colapsado quando não usado.
- **Status Bar:** branch, modificações, scene, runtime, FPS, conexão Cloud, engine version e progresso de tarefas.

### Arquivos e contextos que abrem editores distintos

| Tipo de item | Editor aberto no centro |
|---|---|
| `Arena.scene.json` / `Arena.scene` | Viewport visual 2D ou 3D + Hierarchy |
| `Player.ts` | Monaco / TypeScript com IntelliSense e refactoring |
| `Player.prefab.json` | Prefab Editor + inspector |
| `.glb/.gltf` | Visualizador/model inspector 3D |
| `.png/.jpg/.ktx2` | Preview da imagem/texture |
| Material | Editor de material e parâmetros (node graph futuro) |
| Animation | Timeline, clips e estados |
| `network.config.ts` | Configuração textual + formulário contextual |
| Cloud Database | Schema/dados/permissions (acessando Cloud quando conectado) |
| Build config | Targets, targets compatibility, warnings e artefatos |
| Multiplayer service | Rooms, simulações, métricas, server logs |
| Git diff | Visual scene diff ou diff textual |

### Interações que devem parecer “mágicas”, mas serem previsíveis

1. Arrastar uma entidade na Viewport modifica os dados canônicos da cena via command bus; a mudança fica disponível para Git e IA.
2. Alterar uma propriedade no Inspector salva um novo estado serializável e aparece no projeto.
3. Abrir `Player.ts` ao lado da cena preserva as duas visualizações; hot reload atualiza comportamento sem rebuild completo quando seguro.
4. O agente pode selecionar `Player`, explicar sua hierarquia e componentes, propor mudanças e apresentar diff.
5. `Play → Local Multiplayer → 2 clients` inicia servidor local e duas instâncias, com layout de comparação de estados.
6. `Publish` abre um fluxo claro de target, ambiente, região, tamanho do bundle e compatibilidade client/server.

### Onboarding / primeiros minutos

- Abrir Studio → Create Project / Open Folder / Clone GitHub.
- Escolher 2D/3D + template (Blank 2D, Platformer, RPG, FPS 3D, Multiplayer Arena).
- Preparar runtime/dependências automaticamente, sem exigir configuração manual de Node.js para uso comum.
- Abrir cena de exemplo; botão Play disponível; componentes podem ser criados pelo menu ou IA.
- Opcional: conectar chave do provedor de IA, agente externo, GitHub e Game Cloud.

### UX prioritária para prototipação

1. Cena 3D em tela inteira, Inspector contextual e Console.
2. Cena + Script TypeScript lado a lado.
3. Multiplayer (Room, jogadores, latência, simulador local, Cloud Services).
4. Posteriormente: AI review/diff, asset inspector, Cloud database, Git visual diff e publicação.

---

# PARTE III — ARQUITETURA DA PLATAFORMA

## 8. Visão lógica de alto nível

```text
┌──────────────────────────────────────────────────────────────────┐
│ STUDIO DESKTOP (Electron + React)                                 │
│ Explorer | Scene | Code | Inspector | Git | AI | Build | Debugger │
└───────────────┬───────────────────────────────┬──────────────────┘
                │ editor commands / events      │ MCP / agent tools
                ▼                               ▼
        ┌───────────────────┐          ┌────────────────────┐
        │ EDITOR DOMAIN     │◄────────►│ AI AGENT GATEWAY   │
        │ project model     │          │ permissions/tools  │
        │ transactions      │          │ playtest/context   │
        │ serialization     │          └────────────────────┘
        └─────────┬─────────┘
                  │ canonical scene/project data
                  ▼
        ┌───────────────────────────────────────┐
        │ SHARED ENGINE CORE                     │
        │ ECS | Scene Graph | Systems | Events    │
        │ Schemas | Serialization | Lifecycle    │
        └────────────┬───────────────┬──────────┘
                     │               │
           ┌─────────▼───────┐ ┌─────▼───────────────────┐
           │ CLIENT RUNTIME  │ │ SERVER RUNTIME          │
           │ 2D/3D renderer  │ │ headless simulation     │
           │ input/audio/UI  │ │ authoritative netcode   │
           │ local prediction│ │ rooms / validation      │
           └─────────┬───────┘ └─────┬───────────────────┘
                     │               │
                     └─────┬─────────┘
                           ▼
                 ┌───────────────────────┐
                 │ GAME CLOUD + SOCIAL   │
                 │ auth/save/db/lobbies  │
                 │ matchmaking/chat      │
                 │ deployments/metrics   │
                 └───────────────────────┘
```

**Princípio de fronteira:** o Core **não depende** de React, Electron, PixiJS, Babylon.js, Cloud, DOM ou Colyseus. O Studio é uma interface que edita e testa projetos, não a própria engine. O runtime servidor não importa renderização, DOM, Canvas nem bibliotecas da UI.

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

O **modelo de projeto canônico** deve ser comandado por `EditorCommand`/transações. O Inspector, Viewport, CLI, MCP e eventualmente visual diff devem usar essas operações (ou os mesmos validadores).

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

## 23. Princípio AI-native

A IA é uma **maneira oficial de operar a engine**, não um plugin de chat que só digita arquivos. O Studio oferece chat integrado; agentes externos como Claude Code, Codex e outros clientes MCP podem fazer operações equivalentes por ferramentas documentadas. O usuário deve ter sempre controle, revisões e permissão para executar código/alterar recursos/deployar.

```text
Studio AI Chat          External Agent (Claude Code / Codex / etc.)
      |                                |
      +-----------+--------------------+
                  v
            AGENT GATEWAY
        context / policies / tools
                  |
                  v
             MCP SERVER
                  |
                  v
       EDITOR COMMAND BUS + PROJECT MODEL
          |                 |
          v                 v
   Files/Scenes/Code     Playtest Runtime
          |                 |
          v                 v
     Git Changes       Logs/State/Screenshots
```

**Uma camada de API compartilhada:** o comando `SetComponentProperty` executado pelo Inspector é o mesmo domínio de validação que um MCP `set_component_property`. O agente pode propor comandos transacionais e gerar um plano/diff antes da aplicação. Arquivo modificado externamente também é revalidado.

### Tools de MCP planejadas

| Área | Ferramentas de exemplo |
|---|---|
| Project | `get_project_info`, `list_assets`, `list_scenes`, `get_build_targets` |
| Scene | `get_scene_tree`, `create_scene`, `open_scene`, `inspect_entity` |
| Entities | `create_entity`, `delete_entity`, `reparent_entity`, `duplicate_entity` |
| Components | `add_component`, `remove_component`, `set_component_property`, `get_component_schema` |
| Scripts | `create_script`, `edit_script`, `get_type_errors`, `search_code` |
| Assets | `import_asset`, `get_asset_metadata`, `list_references` |
| Editor | `select_entity`, `focus_viewport`, `get_selection`, `get_open_tabs` |
| Runtime | `play_game`, `pause_game`, `stop_game`, `restart_game` |
| Testing | `simulate_input`, `take_screenshot`, `get_game_state`, `run_test` |
| Diagnostics | `get_logs`, `get_errors`, `get_performance_metrics`, `get_network_debug` |
| Multiplayer | `start_local_server`, `spawn_test_clients`, `set_network_conditions`, `inspect_room` |
| Cloud | `inspect_cloud_config`, `preview_deploy`, `list_environments` |

**Permissões:** leitura, alteração de projeto, execução local, acesso a rede, instalação de dependências, gestão de chaves e deploy de produção são grupos distintos; operações destrutivas/sensíveis podem exigir consentimento. Ferramenta nenhuma deve retornar segredos em texto claro. Confiar no filesystem inteiro sem boundary seria arriscado, especialmente se extensões e assets forem não confiáveis.

## 24. AI Playtester e ciclo de desenvolvimento

Fluxo ideal:

1. Usuário pede: “crie um inimigo que patrulha e persegue o jogador quando próximo”.
2. Agente lê a cena, componentes disponíveis, gameplay systems e schemas.
3. Propõe plano e altera scripts, componentes/prefab e posição de entidades.
4. Studio executa build incremental e mostra errors.
5. Playtest runner inicia cena em sandbox local, captura estado da simulação, inputs e screenshots.
6. Agente simula movimento, ataque e colisão; compara contra critérios declarados.
7. Corrige código/scene se necessário, testa novamente e apresenta resumo.
8. Usuário pode aceitar, ajustar, reverter ou commitar as alterações.

A IA deve preferir **estado estruturado** (posição, vida, eventos, entidades, erros, métricas) além de screenshots. Só visão é mais cara, frágil e difícil de testar de modo determinístico. Instrumentar `get_game_state` e APIs de controle de execução no Core.

### Agentes especializados (futuro)

- Level Design Agent — cenas, prefabs, posicionamento e composição.
- Gameplay Agent — código de mecânicas e componentes.
- UI Agent — HUD, menus, interfaces sociais.
- Multiplayer Agent — netcode, rooms e test harness.
- QA Agent — testes, benchmarks, regressões e network conditions.
- Performance Agent — profiling, assets, bundles e sistemas lentos.

Evitar multiagentes na primeira POC se uma API robusta com um agente já demonstrar valor. Quando adicionar: isolamento por Git worktrees/branches, transações, revisão humana e detecção de conflitos.

### BYOK e planos

- Usuário pode usar sua própria chave de provedor/modelo de IA e agentes conectados por MCP.
- Plano Pro poderia oferecer créditos hospedados, automações de playtest, conveniências colaborativas e recursos de Cloud.
- **MCP e edição local não devem ser bloqueados por assinatura** se o Core for aberto; validar licença e custo real antes de comercializar.
- O app não deve armazenar tokens de IA ou Cloud em scenes/versionamento; usar armazenamento seguro do sistema operacional e secrets manager para backend.

---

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

## 27. Instalação do Studio Desktop

**Direção confirmada:** software desktop para Windows/macOS/Linux. O app fornece editor gráfico/TS, filesystem local, processos de build, engine preview, agent runtime e integração Git.

### Componentes de distribuição

1. **Studio Desktop:** interface instalada no computador (`Electron + React` proposto).
2. **Engine Runtime:** pacotes npm/WASM consumidos por cada projeto, com versões fixadas.
3. **Engine CLI:** ferramenta headless para automação, build, testes e publish.
4. **Optional Cloud Account:** só para sync/hosting/social/IA hospedada conforme serviços.

### Instaladores e experiência

- Windows: `.exe` installer; macOS: `.dmg`; Linux: `.AppImage` ou `.deb` (prioridade exata pendente).
- Primeiro uso: criar/abrir/clonar projeto, escolher template, instalar/preparar dependências gerenciadas e apertar Play.
- Não exigir que iniciantes instalem Node/pnpm/Git manualmente; CLI e ambiente podem ser gerenciados/embarcados quando adequado. Usuários avançados continuam podendo usar ferramentas externas.
- Assinatura de código, atualização automática quando suportada e canais (`stable`, `beta`, `nightly`) futuros.
- **Editor version ≠ Engine version:** Studio `1.4` pode editar projetos runtime `0.9`/`1.1`, sujeito a matriz de compatibilidade; nunca atualizar engine do jogo silenciosamente.
- Projects têm lockfile e continuam acessíveis offline; Cloud é opcional.

### Modelo de processos do Electron

```text
Electron Main (privileged shell, narrow IPC)
  ├─ Window Renderer (React, unprivileged)
  ├─ Project Service (filesystem, metadata, git)
  ├─ Language Service (TypeScript)
  ├─ Build / Asset Worker (isolated child process)
  ├─ Preview Runtime (isolated browser/webview/window)
  ├─ MCP Server (local, permission-scoped)
  └─ Game Server (separate Node process in dev)
```

**Segurança obrigatória:** `contextIsolation`, sandbox nos renderers, IPC explícito e validado, não expor Node diretamente ao frontend, não executar código de jogos dentro do processo privilegiado do Studio. Mesmo para POC, definir separação mínima de processos e permissões.

---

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

## 33. O que seria um MVP validável

Não confundir **visão final da plataforma** com **MVP**. Uma primeira entrega pública pode ser pequena, mas deve validar a tese técnica e a DX.

### POC de arquitetura

1. Core ECS/Scene Graph com serialização de uma cena pequena.
2. Um mundo **2D** e um **3D** renderizados por adapters separados.
3. Editor com Explorer, Viewport, Inspector e Console.
4. Edição de componente refletida em arquivo canônico; undo/redo básico.
5. Script TypeScript altera comportamento com preview e erro visível.
6. Um MCP tool consegue criar entidade / definir propriedade / iniciar playtest.
7. Um servidor local headless consegue sincronizar dois clientes.
8. Build web + server reproduzível executado via CLI.

### MVP de produto posterior

- Studio instalável e seguro em ao menos uma plataforma principal, com plano de portabilidade.
- Templates 2D/3D básicos e inspector de assets.
- Experiência de agente integrada, pelo menos edição de projeto + playtest com logs.
- Arena multiplayer simples, mais kit single-player para testar generalidade.
- Git funcional com project text format e diff de código.
- Cloud mínimo para login guest, um save ou leaderboard e deploy do jogo web/server.
- Documentação e exemplos completos suficientes para testadores externos.

**Não metas do MVP:** MMO operacional, console export, marketplace comercial, render 3D AAA, voice chat, multiplayer lockstep genérico para todos os gêneros, mobile production-ready, autoscale multi-região sofisticado, IA que cria qualquer jogo autonomamente, apps sociais globais cross-game.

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

## 36. Roadmap de implementação recomendado

**Fase 0 — Decisão e protótipos**

- Product Vision, arquitetura high-level, Engine Core RFC-001, UX spec e vertical-slice roadmap.
- Contratos mínimos do project model, commands, scene format e runtime.
- Spike do Electron+Monaco com Viewport e inspector.

**Fase 1 — Engine Core e editor essencial**

- World, ECS, Scene, Prefab, IDs, schema, serialização e migrations iniciais.
- Renderer 2D e 3D mínimos; física 2D/3D para smoke tests.
- Explorer/Hierarchy, tabs, Inspector, gizmos, Play/Stop, console, undo/redo.

**Fase 2 — Agent-native e testing**

- MCP local com 5–10 tools confiáveis, integração Studio/agent, permissões.
- Playtest local, input simulation, screenshots e state introspection.
- File watcher, TypeScript diagnostics, hot reload básico.

**Fase 3 — Multiplayer local**

- Headless server, rooms, networking adapter, 2-player test, sync/prediction/reconciliation.
- Network debugger e cenários de lag/disconnect.
- `Multiplayer Arena` como primeiro teste ponta a ponta.

**Fase 4 — Build & publish**

- `engine build --target web/server`; assets e manifests versionados.
- Pipeline de deploy staging, client CDN e server container simples.
- Compatibilidade client/server e rollback inicial.

**Fase 5 — Cloud e Social essenciais**

- Guest auth, saves, leaderboard, matchmaking básico, observability.
- Friends/parties/presence/text chat conforme priorização posterior.

**Fase 6 — Beta aberto / comunidade**

- Kits oficiais, documentação, instaladores, self-host, templates, Git workflow.
- Testes com desenvolvedores reais, benchmarks, ajustes na DX.

**Observação:** essas fases são **sequência de marcos**, não compromissos de prazo. A estimativa solta de “6 a 10 semanas para uma versão funcional” mencionada anteriormente foi apenas especulativa, não serve como planejamento formal para uma plataforma deste tamanho.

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

## 39. Como o Claude deve interpretar o projeto

**Fatos do contexto:**

- O usuário quer criar uma engine **de verdade**, não só geração de jogos por prompts.
- O usuário escolhe **Unity simplificada** como referência de potência, com UI inspirada em IDE.
- O usuário valoriza muito os módulos prontos de **multiplayer, backend e social**.
- O usuário exige arquitetura **2D/3D desde o início**.
- O usuário quer um **desktop app** e projetos locais, **Git-native**.
- O usuário prefere **visual monocromático, minimalista e espaçado**; rejeitou os mockups neon carregados.
- As referências visuais nesta pasta devem guiar qualquer novo protótipo.
- O usuário quer documentação completa e desenvolvimento com ajuda de IA.

**Regras para o Claude:**

1. Diferenciar **aprovado**, **proposto** e **em aberto**; registrar ADRs.
2. Não gerar UI neon/roxa/azul sem pedido explícito; usar referências aprovadas e respiro.
3. Não prometer “netcode perfeito para qualquer jogo”; fornecer presets e limites claros.
4. Não implementar tudo como um monólito Electron e nem todos os serviços como microsserviços.
5. Manter engine/core, editor, runtime client, runtime headless e Cloud desacoplados.
6. Não empacotar server-only/secrets no client; projetar isolamentos desde a POC.
7. Scripts, scenes, prefabs e configs devem ser versionáveis, fáceis de revisar e compatíveis com Git.
8. Não trocar TypeScript por outra linguagem principal sem discussão e ADR.
9. Não bloquear a engine atrás do Cloud ou do assistente comercial.
10. Sempre criar exemplos de código/estrutura e critérios de teste concretos para cada RFC.
11. Começar com vertical slices implementáveis e medir DX, não redesenhar a Unity inteira antes de validar.
12. Ao receber novos requisitos, atualizar o master context e matriz de decisões.

## 40. Prompt pronto para colar no Claude

> Estou desenvolvendo uma nova game engine TypeScript-first, AI-native, IDE-first e open source, parecida com uma Unity simplificada. Leia integralmente o arquivo `STUDIO_MASTER_HANDOFF.md` e as imagens em `assets/`. Esse documento é a fonte de contexto da conversa inicial: cobre visão, decisões e propostas, arquitetura Core/ECS + 2D/3D, multiplayer/netcode, Game Cloud/Social, IA/MCP, Git/GitHub, build/exportação, app desktop, UI/UX minimalista e roadmap. **Não trate APIs ilustrativas como código já existente e não trate propostas como decisões finais.**
>
> Quero continuar a arquitetura e iniciar a implementação de forma rigorosa. Comece resumindo o estado atual e as decisões abertas mais críticas; em seguida produza um **RFC-001 completo do Engine Core + Project Model** com entidades, componentes, sistemas, Scene Graph, serialização canônica de cenas e prefabs, IDs estáveis, lifecycle, editor command bus e boundaries client/server. Inclua contratos TypeScript implementáveis, layout do monorepo, exemplos de arquivos, casos de erro, migrações, testes e critérios de aceite da primeira POC. Depois proponha vertical slices pequenos para validar 2D e 3D sem precisar construir toda a plataforma. Preserve o design do Studio aprovado nas imagens. Documente trade-offs em ADRs e destaque cada pergunta de arquitetura que necessite validação.

## 41. Primeira tarefa executável sugerida

**Iniciar um monorepo de laboratório** (não uma plataforma inteira):

```text
apps/studio-poc/           # React/Electron shell simples
packages/core/            # World + Scene Graph + Component registry
packages/serialization/   # JSON scene + IDs + validation
packages/editor-core/     # Command bus + undo/redo
packages/renderer-2d/     # 2D basic viewport
packages/renderer-3d/     # 3D basic viewport
examples/core-2d/
examples/core-3d/
```

**Critérios de aceite técnicos:**

- Criar 1 cena 2D e 1 cena 3D em JSON; load/save idempotente.
- Adicionar/mover/remover entidade via command bus; undo/redo confiável.
- Renderizar ambas com adapters distintos usando o mesmo Core.
- Alterar propriedade no Inspector e ver atualização do asset/cena.
- Executar Headless World em Node sem carregar renderer.
- Capturar um teste de regression com state e performance básicos.
- Rodar `pnpm test` e `pnpm build` localmente.

**O que fazer na tarefa seguinte:** agregar MCP `get_scene_tree`, `create_entity`, `set_component_property`, `play_game`, `get_game_state`; depois multi-client local e build separado web/server.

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
