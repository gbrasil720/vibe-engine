# CLAUDE.md — Studio Engine (contexto para Claude Code)

## PRIMEIRO: REQUISITOS ATUALIZADOS EM 29/11/2026

**A direção aprovada mudou:** priorizar uma **engine TypeScript, 100% code-first, AI-native e headless-first**. O **Agent Runtime é o coração do produto**. Ferramentas CLI/MCP permitem criar jogos 2D, 3D e multiplayer, executar, simular, observar, testar, corrigir e gerar build Web sem usar editor visual. O editor visual completo como Unity está **POSTERGADO**, não cancelado. A primeira UI pode ser browser preview/localhost + logs, state, test runs e game view. O app desktop continua previsto depois.

## Leia nesta ordem

1. `docs/README.md` (índice e status).
2. `docs/01-product/product-vision-prd.md` (escopo e promessa).
3. `docs/03-architecture/agent-runtime.md` (principal prioridade).
4. `docs/03-architecture/runtime-control-protocol.md` (session, input, state, screenshot, replay).
5. `docs/03-architecture/engine-core.md` (ECS, Scene TS, 2D/3D, headless).
6. `docs/03-architecture/multiplayer-netcode.md` e `build-distribution.md`.
7. `docs/04-engineering/development-plan.md` e `acceptance-tests.md`.
8. `STUDIO_MASTER_HANDOFF.md` para **TODO** o histórico, visão Cloud/social/branding/Git e imagens.

## O que NÃO fazer

- Não começar por Editor Visual, Electron, Inspector editável, Scene gizmos ou Godot/Unity clone.
- Não declarar que snippets conceituais ou APIs descritas já estão implementados.
- Não tratar Colyseus, Rapier, PixiJS, Babylon.js ou versões como decisões definitivas sem spike/ADR.
- Não transformar Cloud, Chat, Friends, Marketplace ou 3D AAA em pré-requisitos para o primeiro vertical slice.
- Não confundir screenshot com teste suficiente: preferir asserts de estado/evento + replay, complementar com render.
- Não incluir server-only/secrets no browser; não executar código de terceiros sem isolamento e limits.
- Não publicar/deletar/instalar dependências externas sem autorização apropriada do desenvolvedor.
- Não produzir UI com neon/gradientes/visual gamer: design aprovado é monocromático, arejado e sóbrio.

## Regras de arquitetura

- **Code Is Source of Truth**: código TS + recursos versionados em disco; Git/GitHub native.
- **No Editor Dependency**: todas as ferramentas essenciais funcionam por CLI/MCP/headless.
- **Agent Observability**: session ID, tick, input, ECS state, events, physics, screenshot/trace, metrics, network diagnostic.
- **2D & 3D**: Core comum, renderer/physics adapters; provas reais cedo; server headless.
- **Multiplayer by genre**: server authority, prediction/reconciliation, sync, lobbies, social e cloud no roadmap; não universalizar técnicas.
- **Build Web first**: client HTML/JS/WASM/assets; server Node isolado; manifest por versão e commit; self-host possível.
- **Design**: `assets/referencia-aprovada-layout.jpg` e telas individuais são referência estética, não prioridade funcional do MVP.
- **Open source**: engine e CLI abertas; Game Cloud opcional; licença por decidir.

## Sua primeira tarefa no novo repositório

Criar plano executável e RFC/ADR curto para validar **Core + Runtime Controller** (sem UI). Implementar POC vertical de cena 2D e cena 3D programáveis em TS; `engine create`, `engine dev`, `engine run --headless`, pause/step/observe/input + teste básico e build Web. Após passar em QA, MCP tools e playtest autônomo; depois multiplayer headless com 2 clientes e network emulator. Documentar qualquer API realmente implementada de forma distinta das ilustrações aqui.

## Comportamento esperado do Claude

Se repositório estiver vazio, gere estrutura e primeira tarefa; se houver código, inspecione antes de editar. Evite pedir novamente decisões que já estão confirmadas. Quando houver decisão aberta material, apresente trade-offs e ADR; preserve viabilidade/escopo. Registre resultados reais de comandos/testes e não afirme execução sem logs. Verifique build, lint e testes; forneça evidências de screenshots/traces se disponíveis. Crie mudanças pequenas e reversíveis em Git. Atualize docs conforme implementa.

## Documentos de referência

- `STUDIO_MASTER_HANDOFF.md`: contexto integral e histórico.
- `docs/README.md`: índice atual.
- `docs/02-design/studio-ux.md`: UX atual + visual.
- `examples/`: snippets **não executáveis**, exemplificando a API ideal.
- `archive/`: documento v0.1 anterior, **superado onde houver conflito com v0.2**.
