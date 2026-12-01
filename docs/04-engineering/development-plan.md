# Development Plan — Prioridades e tarefas para Claude Code

**Documento executivo.** Nenhuma implementação é afirmada como existente. Projeto amplo; avançar por vertical slices, validar engine + DX + testes antes de cloud/editor visual. O trabalho do Claude deve manter RFCs/ADRs atualizados junto ao código.

**Backlog vivo:** GitHub Issues de `sergiobanhos/vibe-engine`, com um milestone por fase e épicos com sub-issues. Fases 0–2 estão detalhadas em tasks; fases 3–6 são épicos placeholder, detalhados só após o gate anterior. Um `engine build --target web` mínimo foi antecipado para a Fase 1 (POC-A/B); a robustez do build continua na Fase 4.

## Fase 0 — Fundação e decisões (P0)

- [x] ADR-0005: toolchain (Node 24 type stripping, TS 7, pnpm, node:test).
- [x] RFC-001 Core: ECS, scenes TS, ID declarativo, sistema scheduler, fixed tick, snapshots (`docs/03-architecture/engine-core.md`, #2).
- [x] RFC-002 Agent Runtime: sessões, tools, capabilities, policy, artifacts (`docs/03-architecture/agent-runtime.md`, #3; parcialmente implementada, o que falta está marcado PROPOSTO).
- [ ] RFC-003 Protocolo: command envelope, events, state inspect, test harness.
- [x] Spikes #5/#6/#7 → ADR-0006 (Pixi, Babylon, Rapier deterministic; hash igual em macOS arm64 Node/Chrome e Linux x86_64).
- [x] ADR-0007: licença MIT OR Apache-2.0.
- [x] ADR-0008: `@vibe-engine/engine`, CLI `vibe`, `npm create vibe-engine`.
- [x] ADR-0009: CLI é o contrato dos agentes; MCP é adaptador fino.
- [ ] ADR-0010 (Proposta): shaders em GLSL ES 3.0 com prelúdio por alvo, código em `*.shader.ts` (#125).
- [x] World headless mínimo com `step/observe` (#8).

**Gate:** demo de World headless que responde `step/observe`, sem UI ou Cloud; spike 2D/3D comprovado.

## Fase 1 — Core jogável 2D + 3D (P0)

Referência de API e estrutura de projeto: `docs/01-product/developer-experience.md`, `docs/03-architecture/engine-feature-map.md` e `examples/projects/`. A RFC-001 (#2) fecha os nomes antes do código.

- [ ] Criar monorepo e packages mínimos `core`, `scene`, `renderer-*`, `physics-*`, `runtime-*`, `cli`.
- [ ] ECS com schema `t.*`, systems com stages (#12); eventos e listeners (#54); resources (#55).
- [ ] Save versionado com migrações e storage por ambiente (#56).
- [ ] UI básica com ids estáveis e foco (#58); áudio básico (#59).
- [ ] Tilemap, câmera 2D e spritesheet (#60).
- [ ] Descoberta por sufixo + `vibe.config.ts` (#57).
- [ ] Template 2D jogável: input, camera, player, collision, sprite, jump.
- [ ] Template 3D jogável: GLB, camera, light, input, collision, movement.
- [ ] `npm create vibe-engine`, `vibe dev`, HMR/safe restart e browser preview.
- [ ] Asset registry com import GLB/PNG/WASM e diagnósticos.
- [ ] Separar client/server/shared no build e nos imports.

**Gate:** ambos são controláveis, renderizam e passam teste smoke; zero requisito de Inspector/gizmo.

## Fase 2 — Agent Runtime e AI Playtesting (P0)

- [ ] Criar Runtime Controller com `start/pause/resume/step/reset/stop`.
- [ ] Introspecção de estado ECS, events, physics data e logs tipados.
- [ ] Registro único de comandos: CLI `vibe session`/`info`/`docs` com `--json` versionado (ADR-0009); adaptador MCP gerado do mesmo registro (P1, #41).
- [ ] Simulação de inputs com tick index e fixtures.
- [ ] Snapshot/trace/replay determinístico onde possível.
- [ ] Headful screenshot runner separado de headless simulation.
- [ ] Report JSON com links para logs, status, diffs, screenshots, fails e version metadata.
- [ ] Policies de sandbox, limites de tempo/CPU e autorização para mudanças destrutivas.
- [ ] Demonstrar loop agente altera código → testa → detecta erro → corrige → reexecuta.

**Gate:** agente externo finaliza uma alteração de gameplay com evidências geradas pelo runner, sem cliques manuais de editor.

## Fase 3 — Multiplayer vertical slice (P0/P1)

- [ ] Headless `ArenaRoom` e duas instâncias Client.
- [ ] Input seq/ticks, servidor autoritativo, replication, ACK.
- [ ] Client prediction, reconciliation e interpolation com testes de divergência.
- [ ] Network emulator: latency, jitter, loss, disconnect/reconnect.
- [ ] Network debug telemetry com headless API para agente.
- [ ] Testes de authority, version mismatch, bandwidth e tick p95.

**Gate:** em 100ms RTT simulado, movimento é responsivo e converge com estado oficial dentro de tolerância definida em teste; sem presumir valores de performance não medidos.

## Fase 4 — Build Web / Server + robustez (P0)

- [ ] `build web` gera index.html, JS/WASM/assets e manifest.
- [ ] `build server` gera Node headless e manifests compatíveis.
- [ ] Smoke no browser real, Node headless e testes client/server.
- [ ] Check contra imports secrets/server-only no bundle cliente.
- [ ] Demo self-host em static hosting + servidor Docker com roteiro documentado.
- [ ] HMR, asset hashing, source maps e DX de erros.

**Gate:** usuário gera build web e servidor em ambiente limpo, sem Studio e sem Cloud.

## Fase 5 — Templates, Developer Experience e beta (P1)

- [ ] Templates e game kits 2D/3D/multiplayer com README, examples e tests.
- [ ] Preview com Game/Code/Agent Runs/Tests/Network/Build.
- [ ] Integrar Git/worktrees, diff preview, rollback controlado.
- [ ] Telemetria e profiler focados em debugging, com uso local.
- [ ] Documentação pública, quickstart, APIs, exemplos e validação com devs externos.

## Fase 6 — Game Cloud, Social e desktop (P2)

- [ ] Control Plane, player auth, saves, leaderboard, hosting multiplayer, matchmaking.
- [ ] Friends, chat, parties, invites, block/report/rate-limits/moderação.
- [ ] Studio Electron/React/Monaco como shell sem refazer CLI/MCP/preview.
- [ ] Edição visual de scene/Inspector mutável, visual diff e marketplace em fases posteriores.

## Prioridade e não objetivos

**P0** = provar engine real + Agent Runtime + Web export. **P1** = DX e netcode/testes mais completos. **P2** = Cloud/Studio/marketplace. Não iniciar por backend SaaS, UI visual complexa, 3D AAA, microserviços distribuídos ou multiplayer MMO. Todos permanecem na visão, mas consumiriam o orçamento antes de validar o produto principal.

## Definition of Done por feature

- API documentada e explicitamente versionada; testes unit/integration; exemplos reais TS; diagnostics; modo headless; pelo menos um cenário no MCP/tool registry se relevante; build Web não regressivo; resumo de limitações; ADR quando altera interfaces ou dependências.
