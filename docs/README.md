# Documentação técnica — índice canônico (v0.2, 2026-11-29)

**Direção atual:** game engine TypeScript, 100% code-first, headless-first, AI-native. Agent Runtime, CLI, MCP, testes e preview são prioridade; editor visual completo fica para uma etapa posterior. As APIs são exemplos propostos, **não código implementado**. O documento original v0.1 foi preservado em `archive/`.

## Leia nesta ordem

1. `../CLAUDE.md`: regras e primeira tarefa do Claude Code.
2. `../STUDIO_MASTER_HANDOFF.md`: contexto integral, histórico, decisões, imagens, cloud, social e arquitetura.
3. `01-product/product-vision-prd.md`: requisitos e escopo.
   - `01-product/developer-experience.md`: como é fazer um jogo (conceitos, CLI, TDD, agentes, convenções de arquivos). PROPOSTO.
   - `01-product/landscape.md`: comparação com Phaser, Godot e ForgeAX, e o que adotamos.
4. `03-architecture/overview.md` e `engine-core.md` (**RFC-001, aceita**: API do Core, tick, snapshot, determinismo).
   - `03-architecture/engine-feature-map.md`: inventário de subsistemas e formatos com prioridade. PROPOSTO.
5. `03-architecture/agent-runtime.md` (RFC-002: sessão, tools, capabilities, artifact store; parcialmente implementada) e `runtime-control-protocol.md` (RFC-003): prioridade técnica central.
6. `03-architecture/multiplayer-netcode.md`: servidores/rooms/replicação e agentes de teste.
6b. `03-architecture/ai-asset-generation.md` (RFC-005, PROPOSTO): `vibe gen` para sprites, texturas, modelos 3D e áudio via provedores de IA atrás de adapters.
7. `03-architecture/build-distribution.md`, `git-project-format.md`, `cloud-social.md`, `game-systems.md`.
8. `02-design/studio-ux.md`: design minimalista e nova DX.
9. `04-engineering/development-plan.md` e `acceptance-tests.md`: marcos e Definition of Done.

**Status:** CONFIRMADO = decisão expressa de produto; PROPOSTO = arquitetura ainda sem spike; ABERTO = requer ADR; POSTERGADO = visão preservada, fora do MVP. Decisões mais recentes prevalecem. Não preencher lacunas presumindo que snippets conceituais são pacotes funcionais.
