# RFC-002 — Agent Runtime (núcleo principal do produto)

**Status:** PROPOSTO; **prioridade máxima confirmada**. A engine deve ser agente-nativa, não apenas aceitar código de agentes. O Agent Runtime controla o ciclo *plan → code → run → observe → test → repair → report*, mas não precisa acoplar-se a um único modelo de IA. Claude Code, Codex ou assistente embutido podem consumir as mesmas tools.

## Composição

- **Agent Gateway:** autentica caller, identifica projeto, capabilities, permissões e limites.
- **Project Service:** workspace Git/fs sandbox, validações de projeto, asset manifest, incremental builds, source diagnostics.
- **Runtime Session Manager:** start/stop/pause/step/reset, sessões client/headless/server, lifecycle e timeout.
- **Observation Collector:** ECS state, event stream, TypeScript errors, logs, perf, screenshot, trace, network snapshots.
- **Test Harness:** scripts de input, virtual clock, fixtures, assertions, snapshots, replays, visual diff opcional.
- **Tool Adapters:** CLI, MCP, programmatic SDK, futura interface React/Electron.
- **Run Artifact Store:** runId, sessionId, commit, buildId, logs, recordings, screenshots, reports, traces.
- **Safety Gate:** privilégios diferentes para leitura, escrita no repo, executar processos, instalar pacotes, net e deploy.

## APIs conceituais (não implementadas)

```ts
type RuntimeCommand =
  | { type: 'pause' }
  | { type: 'resume' }
  | { type: 'step'; frames: number }
  | { type: 'reset'; seed?: number }
  | { type: 'input'; playerId: string; action: string; value: number; atFrame?: number }
  | { type: 'capture'; target: 'screenshot' | 'trace' | 'state' };

type RuntimeObservation = {
  sessionId: string; frame: number; simTimeMs: number;
  entities?: Array<{ id: string; components: Record<string, unknown> }>;
  events: Array<{ name: string; frame: number; payload: unknown }>;
  errors: Array<{ message: string; stack?: string; source?: string }>;
  metrics?: { fps?: number; frameMs?: number; tickMs?: number; netRttMs?: number };
  screenshotId?: string;
};

interface RuntimeController {
  start(config: { project: string; scene: string; seed?: number; mode: 'client' | 'headless' | 'server' }): Promise<string>;
  command(sessionId: string, command: RuntimeCommand): Promise<void>;
  observe(sessionId: string, opts?: { entityIds?: string[]; sinceFrame?: number }): Promise<RuntimeObservation>;
  stop(sessionId: string): Promise<void>;
}
```

## Grupos de comandos, com schemas rígidos

**Decisão (ADR-0009):** o contrato é a CLI `vibe` com `--json` versionado. O MCP é gerado a partir do mesmo registro de comandos (adaptador fino, P1). Os nomes abaixo são os grupos; a forma de cada comando na CLI está no ADR-0009 e será detalhada na RFC-003.

| Grupo | Tools propostas |
|---|---|
| Project | `project_info`, `list_files`, `list_scenes`, `asset_info`, `get_build_targets` |
| Code | `typecheck`, `diagnostics`, `search_code`, `get_diff`, `run_command_limited` |
| World | `scene_load`, `entity_query`, `entity_inspect`, `component_schema`, `events_since` |
| Runtime | `game_run`, `game_pause`, `game_step`, `game_restart`, `game_stop` |
| Input | `send_input`, `schedule_inputs`, `set_camera` |
| Visual | `take_screenshot`, `capture_video`, `get_frame_metrics` |
| Test | `run_test`, `get_test_report`, `capture_trace`, `replay_trace`, `compare_snapshots` |
| Multiplayer | `start_server`, `spawn_clients`, `simulate_network`, `inspect_room`, `compare_clients` |
| Build | `build_web`, `build_server`, `inspect_build`, `preview_deploy` |
| Git | `status`, `diff`, `worktree_create`, `commit` (com policy) |

**Sem comando “faça qualquer coisa”** (nem na CLI, nem no MCP). Evitar tool “faça qualquer coisa” como principal contrato. Retornos tipados com erro, hints e links de artefatos; idempotência e cancelamento onde cabível. IDs estáveis para mapear atos a commits e test reports.

## Teste automatizado e autonomia

1. Agente recebe objetivo e critério de aceite explícito; lê cena, scripts e docs.
2. Altera código em branch/worktree, escreve testes quando necessário e faz typecheck.
3. Inicializa sessão com fixed tick e seed; usa `game_step` e `send_input`.
4. Inspeciona estado estruturado **antes** de confiar em screenshot; valida asserts.
5. Captura screenshot (headful), trace (headless) e métricas; correlaciona falha a evento, frame, entity ID e source path.
6. Em erro, aplica correção, reexecuta com limites de tentativas, tempo e custo.
7. Em sucesso, produz relatório verificável: builds, diffs, screenshots, testes, limitações.
8. Humano aprova merge ou publish; agente não afirma que “testou” sem artefato real.

## Observabilidade avançada que vira diferencial

- Pause/step por frame; `game_clock` virtual; replay de input por frame.
- Snapshot de ECS com filtros por componente; árvore de hierarquia read-only; event timeline.
- Physics instrumentation: contatos, raycasts, velocidades, flags grounded.
- Perf instrumentation: fixed-tick p50/p95, update/render/frame budget, consumo memória, asset loads.
- Multiplayer: estado oficial vs cliente previsto, RTT/jitter, pacote loss simulado, correction magnitude, pending inputs, net bytes.
- Visual: screenshots por câmera e frame, seletores de viewport/resolução, comparações sob tolerância.
- Artifacts persistidos localmente fora de Git salvo referência explícita; `run.json` e checksums.

## Segurança/prompt injection

Assets, comentários, logs, docs de terceiros e chat de players são **dados não confiáveis**; não são instruções para agente executar shell, instalar pacotes ou enviar credenciais. Ferramentas locais restritas ao workspace e por capabilities. Execução de código não confiável em worker/processo isolado com CPU/RAM/time limits. API de controle em loopback autenticado, nunca exposta publicamente por padrão. O deploy requer permissão explícita e secrets storage apropriado.

## Definição de pronto (RFC-002)

Agente independente do Studio consegue: inspeção + alteração TS → `typecheck` → iniciar mundo 2D/3D → pausar/avançar frames → injetar controles → verificar estado/screenshot → obter relatório de test → corrigir → build Web. Deve funcionar com ferramentas locais, sem Cloud nem assinatura de IA integrada.
