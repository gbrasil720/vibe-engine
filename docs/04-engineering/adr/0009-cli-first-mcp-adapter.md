# ADR-0009 — CLI é o contrato dos agentes; MCP é um adaptador fino

- **Data:** 2026-11-30
- **Status:** ACEITO
- **Afeta:** RFC-002 (Agent Runtime, #3), RFC-003 (protocolo, #4), #41 (MCP), #67 (contexto de agente), `templates/agents/AGENTS.engine.md`

## Contexto

Os docs tratavam o MCP como a interface principal dos agentes. Mas os agentes que mais usamos (Claude Code, Codex, Cursor) rodam comandos de shell muito bem. Manter duas interfaces completas (CLI e MCP) dobraria a implementação, a documentação e os testes.

Mesmo assim, o MCP ainda tem valor em quatro casos:
- agentes sem shell (Claude Desktop, claude.ai, apps);
- lista de tools com schema;
- erros estruturados;
- permissão por ação.

## Decisão

1. **A CLI `vibe` é o contrato.** Toda capacidade do Agent Runtime existe como comando, e cada comando aceita `--json`.
2. **Saída `--json` estável e versionada.** Todo JSON traz `"schema": "vibe.cli/<versão>"`. Erros também são JSON (`{ "error": { "code", "message", "hint", "source" } }`), e o exit code é diferente de zero quando há erro.
3. **Sessão viva pela CLI.** `vibe session ...` fala com um processo de runtime local, que é o próprio `vibe dev` ou um daemon iniciado por `vibe session start`, em `127.0.0.1` com token em `.vibe/session`. Os comandos são curtos e o estado fica no processo.
4. **MCP é gerado, não escrito.** Cada comando declara o schema de entrada e saída num registro único, e `vibe mcp` expõe esse registro como tools. O MCP não tem lógica própria: é só outra porta para os mesmos comandos.
5. **Prioridade:**
   - Fase 1 entrega só a CLI.
   - Fase 2 entrega a CLI de sessão (`vibe session`), o test harness e o adaptador MCP.
   - O adaptador MCP é P1. É barato, mas não bloqueia nenhum gate.

## Comandos de sessão (proposta, detalhada na RFC-003)

```text
vibe session start --scene level-1 --seed 1 [--headless]     → { "session": "s_31" }
vibe session step s_31 600
vibe session input s_31 jump --press | move 1 --frames 30
vibe session inspect s_31 slime-2 [--components Transform2D,Patrol]
vibe session events s_31 [--since 540] [--filter 'physics.*']
vibe session screenshot s_31                                   (só com renderer)
vibe session stop s_31
vibe docs search "<termo>" | vibe docs show <tópico>          (docs da versão instalada)
```

| Antes (tool MCP) | Agora (CLI; o MCP espelha com o mesmo nome) |
|---|---|
| `game_run`, `game_step`, `game_pause`, `game_stop` | `vibe session start/step/pause/stop` |
| `send_input`, `schedule_inputs` | `vibe session input` |
| `entity_query`, `entity_inspect`, `events_since` | `vibe session query/inspect/events` |
| `take_screenshot` | `vibe session screenshot` |
| `run_test`, `get_test_report` | `vibe test --json` |
| `typecheck` | `vibe check --json` |
| `build_web` | `vibe build web --json` |
| `component_schema`, `project_info` | `vibe info [--component X] --json` |
| `docs_search`, `docs_read` | `vibe docs search/show` |
| queries custom de resource (`voxel_get`) | `vibe session query s_31 voxel_get --x 1 --y 2 --z 3` |

## Complementos (2026-11-30, depois da comparação em `docs/01-product/landscape.md`)

- **Descoberta:** `vibe help --tree --json` lista todos os comandos com o schema de entrada e saída; `vibe help <comando> --json` mostra um só. Sai do mesmo registro de comandos. P0.
- **Erros:** `{ "error": { "code", "message", "expected", "detail", "hint", "source" } }`. `code` vem de uma lista fechada por comando (documentada no `help`), `expected` diz o que o comando esperava, e `detail` é tipado por código. P0.
- **`revision`:** toda observação de sessão devolve `revision`. Um comando que recebe uma revision antiga falha com `session-revision-stale`, em vez de agir sobre um estado que o agente não viu. P0, detalhado na RFC-003.
- **Saída compacta:** o `--json` padrão cabe num orçamento de tamanho; `--detail` traz o relatório completo. P1.
- **Recibos:** cada chamada grava argumentos, resultado e artefatos em `.vibe/receipts/`. P1.

## Consequências

- O `AGENTS.md` gerado mostra a CLI primeiro; o MCP aparece como alternativa.
- Testes de aceitação do Agent Runtime rodam pela CLI. Um teste extra garante que cada comando aparece como tool MCP com o mesmo schema.
- Uma permissão por ação (capabilities em `vibe.config.ts > agent`) vale para os dois caminhos, porque o registro de comandos é único.
- **Risco:** saídas de CLI tendem a mudar sem aviso. Mitigação: o schema JSON versionado, mais um teste de snapshot da saída `--json` de cada comando.
