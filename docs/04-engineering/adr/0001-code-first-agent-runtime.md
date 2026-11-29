# ADR-0001 — Code-first, headless-first, Agent Runtime como prioridade

- **Data:** 2026-11-29
- **Status:** ACEITO (decisão de produto)
- **Contexto:** proposta inicial replicava UX de Unity simplificada com inspector e scene editor; usuário decidiu priorizar engine feita para vibe coding e agentes, não editor visual.
- **Decisão:** toda criação/execução/teste/build deve ocorrer por TypeScript, SDK, CLI e MCP sem Studio. Investir primeiro em runtime observável, controle programático, testes/replay, multiplayer headless e browser preview. Editor visual completo fica para depois.
- **Consequências:** não investir MVP em editor Scene/Prefab mutável, gizmos, AST rewrite; fortalecer CLI, schemas, ID estável, eventos, testes, capabilities e segurança. Preview pode ser browser localhost; app desktop futuro permanece.
- **Risco:** cenas 100% code-first podem dificultar autoria visual manual; mitigar com helpers declarativos, templates e preview, e depois desenvolver ferramentas visuais complementares.
