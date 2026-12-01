# RFC-002 — Agent Runtime (núcleo principal do produto)

**Status:** PARCIALMENTE IMPLEMENTADO (revisado em 2026-12-01, issue #3); **prioridade máxima confirmada**. A engine deve ser agente-nativa, não apenas aceitar código de agentes. O Agent Runtime controla o ciclo *plan → code → run → observe → test → repair → report* sem se acoplar a um modelo de IA: Claude Code, Codex, Cursor ou um assistente embutido consomem as mesmas tools.

Desde o ADR-0009, **o contrato é a CLI `vibe`** com `--json` versionado (`vibe.cli/1`), e o MCP vai ser um adaptador gerado do mesmo registro de comandos. Este documento separa o que existe no código (**IMPLEMENTADO**, com a issue/PR) do que ainda é desenho (**PROPOSTO**). Os detalhes de cada comando ficam em `engine-core.md` §16 e `runtime-control-protocol.md` (RFC-003); aqui fica o modelo.

## 1. Composição

| Peça | Papel | Hoje |
|---|---|---|
| **Registro de comandos** (Tool Adapters) | Cada comando declara flags, saída, erros fechados e capability. `vibe help --tree --json` sai dele. | IMPLEMENTADO: `packages/cli/src/registry.ts` (#28, #84). Adaptador MCP: PROPOSTO (#41). SDK programático: só `main(argv, io)` de `@vibe-engine/cli`. |
| **Safety Gate** (Agent Gateway) | Capabilities por grupo, bloqueio com motivo, limites por sessão. | Em revisão no PR #169 (#43), ver §4. Não há autenticação de caller: o agente é quem roda a CLI. |
| **Project Service** | Carrega `vibe.config.ts`, descobre `src/**`, valida ids, assets, mapas, shaders e tipos. | IMPLEMENTADO: `vibe info`, `vibe check` (typecheck com arquivo:linha:coluna, #42), `vibe assets`, `vibe map`. Builds incrementais e sandbox de fs: PROPOSTO. |
| **Runtime Session Manager** | Sessão viva parada no tick 0, step/pause/resume/reset/input, idle timeout. | IMPLEMENTADO: `vibe session ...` (#31–#34, #157), só headless. |
| **Observation Collector** | Estado ECS, eventos, erros com source, logs, hash, screenshot. | IMPLEMENTADO em parte: `session inspect/query/events/state`, `run --json`, `screenshot` (#161). Métricas por run, rede: PROPOSTO. |
| **Test Harness** | `gameTest` + `vibe test`, replay por hash, comparação visual. | IMPLEMENTADO: #36, #37, #38. `netTest`/`perfTest`: PROPOSTO. |
| **Run Artifact Store** | `.vibe/runs/<runId>/` com `run.json`, eventos, logs, inputs, trace e PNG. | IMPLEMENTADO: #39 (#160), #161. Ver §5. |

## 2. Sessão e `RuntimeController` (revisado)

### 2.1 Como é hoje (IMPLEMENTADO, #157)

Uma sessão é **um processo** (`vibe session start` sobe `session-daemon.ts`, separado do terminal) com um `World` do projeto. Ela não é um objeto dentro da CLI. Cada comando `vibe session <verbo>` é curto: acha a sessão em `.vibe/sessions/<id>.json` (a única aberta ou `--session <id>`) e faz uma chamada RPC.

- **Transporte:** HTTP `POST /rpc` em `127.0.0.1` (porta livre), `Authorization: Bearer <token>`, `Host` conferido (contra DNS rebinding), corpo de no máximo 1 MiB.
- **Envelope (RFC-003):** `{ protocolVersion: 1, requestId, method, payload }` → `{ requestId, ok, result | error: { code, message, expected?, detail?, hint?, source? } }`.
- **Ciclo de vida:** `start` (cena e seed, parada no tick 0) → `step`/`input`/`resume`/`pause`/`reset`/`save` → `stop`. A sessão fecha sozinha depois de `--idle` minutos sem comandos (padrão 30). Com o PR #169, ela também fecha ao estourar `--timeout`/`--max-cpu`, gravando o run antes.
- **Consistência:** toda resposta traz `{ session, frame, revision }`. `revision` sobe a cada mudança, e um comando que muda estado com `--revision` antiga falha com `session-revision-stale`.
- **Determinismo:** a mesma sequência de inputs na sessão dá o mesmo hash do `vibe run --inputs`.

O "controller" no código é o `SessionHost` (`session-host.ts`), que o daemon expõe e os testes chamam direto:

```ts
// packages/cli/src/session-host.ts (real)
interface SessionOptions { id: string; root: string; scene?: string; seed?: number; saveDir?: string }
interface SessionHost {
  call(method: string, payload: Record<string, unknown>): Promise<object>; // erros são CliError com código fechado
  close(): void;
}
```

### 2.2 Interface revisada

O rascunho anterior (`start/command/observe/stop` com um `RuntimeCommand` genérico e um `RuntimeObservation` único) mudou em três pontos:

- não há `command` genérico: cada verbo tem payload e resposta próprios, como na CLI;
- não há `observe` único: a observação é paginada e filtrada (`query`, `inspect`, `events`, `state`), porque o estado inteiro não cabe no contexto de um agente;
- toda resposta leva `revision`.

A interface abaixo descreve o contrato. O transporte pode ser o RPC de hoje, o MCP ou um SDK.

```ts
type Head = { session: string; frame: number; revision: number };
type Status = Head & { scene: string; seed: number; running: boolean; simTimeMs: number; tickRate: number; hash: string; entities: number; error: WorldError | null };
type WorldError = { frame: number; message: string; source?: string };
type InputChange = { frame: number; action: string; value: boolean | number | [number, number]; player?: string };

interface RuntimeController {
  // IMPLEMENTADO (vibe session start/list/stop)
  start(opts: { root: string; scene?: string; seed?: number; saveDir?: string; idleMinutes?: number; limits?: { timeout: number; cpu: number } /* PR #169 */ }): Promise<Status>;
  list(root: string): Promise<Array<{ id: string; pid: number; scene: string; seed: number; startedAt: string }>>;
  stop(session: string): Promise<void>;

  // IMPLEMENTADO: mudam o estado; aceitam `revision` (session-revision-stale)
  step(session: string, frames: number, revision?: number): Promise<Status & { stepped: number; events: Record<string, number> }>;
  resume(session: string, revision?: number): Promise<Status>;   // tempo real; erro pausa
  pause(session: string): Promise<Status>;
  reset(session: string, opts?: { seed?: number; scene?: string; revision?: number }): Promise<Status>;
  input(session: string, change: { action: string; value?: unknown; press?: boolean; frames?: number; at?: number; player?: string } | { changes: InputChange[] }, revision?: number): Promise<Head & { scheduled: InputChange[] }>;
  save(session: string): Promise<Head & { runId: string; artifacts: string }>; // .vibe/runs/<runId>/

  // IMPLEMENTADO: só leem
  status(session: string): Promise<Status>;
  query(session: string, opts?: { with?: string[]; limit?: number; cursor?: string }): Promise<Head & { total: number; entities: Array<{ id: string; components: string[] }>; next: string | null }>;
  inspect(session: string, entity: string, components?: string[]): Promise<Head & { entity: string; hidden: boolean; components: Record<string, unknown> }>;
  events(session: string, opts?: { since?: number; filter?: string[]; limit?: number }): Promise<Head & { total: number; oldest: number | null; events: Array<{ frame: number; name: string; payload: unknown }> }>;
  state(session: string, opts?: { inputs?: number }): Promise<Head & { scene: string; states: string[]; resources: Record<string, unknown>; inputs: InputChange[] }>;

  // PROPOSTO
  screenshot?(session: string, opts?: { camera?: string; width?: number; height?: number }): Promise<Head & { runId: string; file: string }>; // precisa de sessão com renderer (vibe dev)
  metrics?(session: string, window?: number): Promise<Head & { tickMs: { p50: number; p95: number; max: number } }>;
}
```

**PROPOSTO, sem data:**
- `target: 'browser' | 'server'` no `start`: `vibe dev` hospedando a sessão, ou um servidor multiplayer com clientes de teste;
- `scene.load` separado: hoje é `reset --scene`;
- `events.subscribe` em stream;
- cancelamento de um `step` longo. Hoje ele roda até o fim ou até o limite de tempo do PR #169.

## 3. Tools: grupos e comandos reais

Sem comando "faça qualquer coisa", nem na CLI nem no MCP. Retornos tipados com erro, `hint` e caminho de artefato. O MCP espelha cada comando com o mesmo nome e schema (ADR-0009).

| Grupo | Comandos que existem | Capability (PR #169) | PROPOSTO |
|---|---|---|---|
| Project | `vibe info [--component]`, `vibe assets`, `vibe map show/check`, `vibe help --tree --json` | `read` | `vibe docs search/show`, `list_files`, `get_build_targets` |
| Code | `vibe check` (typecheck + ids + assets + shaders) | `read` | `search_code`, `get_diff`, `run_command_limited` |
| World | `vibe session query/inspect/events/state/status` | `read` | `component_schema` próprio (hoje em `vibe info --component`) |
| Runtime | `vibe run --headless`, `vibe session start/step/pause/resume/reset/save/stop`, `vibe dev` | `run` | sessão no `vibe dev` |
| Input | `vibe session input` (`--press`, `--frames`, `--at`, `--file`), `vibe run --inputs` | `run` | `set_camera` |
| Visual | `vibe screenshot` (tick exato, `--compare`, `--update`) | `run` | `vibe session screenshot`, vídeo, métricas de frame |
| Test | `vibe test`, `vibe replay <runId>`, `vibe runs` | `test`, `run`, `read` | `--render`, `--net`, `--perf` |
| Multiplayer | `vibe serve`, `vibe dev` com servidor | `run` (`--host` fora de loopback: `network`) | `spawn_clients`, `simulate_network`, `inspect_room`, `compare_clients` |
| Build | `vibe build` (site estático + servidor quando há `net`), `vibe create` | `build:web`, `create` | `inspect_build`, `preview_deploy` |
| Git | nenhum (o agente usa o próprio `git`) | — | `worktree_create`, `commit` com policy |

## 4. Capabilities e policy (PR #169, issue #43; em revisão)

**Modelo:** uma capability por **grupo**, declarada no registro: `capability` em cada comando. Flags que mudam o risco declaram a sua, e flags de caminho de saída são marcadas `writes`. O MCP herda o mesmo modelo, porque sai do mesmo registro.

| Capability | Cobre | No padrão do agente |
|---|---|---|
| `read` | info, assets, check, map, runs, help, leitura de sessão | sim |
| `run` | run, replay, screenshot, dev, serve, comandos de sessão que mudam estado (escrevem só em `.vibe/`) | sim |
| `test` | `vibe test` | sim |
| `build:web` | `vibe build` | sim |
| `network` | escutar fora de `127.0.0.1` (`dev --host`, `serve --host 0.0.0.0`) | não |
| `create` | `vibe create` (pasta nova fora do projeto atual) | não |
| `write:src`, `write:tests`, `build:server`, `generate:assets` | reservados para ferramentas de arquivo, build de servidor separado e `vibe gen` (RFC-005) | `write:*` e `build:server` sim; `generate:assets` não |

- **Quando vale:** só no **modo agente**, `VIBE_AGENT=1` no ambiente. O agente declara; o adaptador MCP vai ligar sempre. Fora dele, a CLI de um humano não muda.
- **Configuração:** `vibe.config.ts > agent.capabilities` substitui o padrão. Nome desconhecido bloqueia tudo (fail closed). Mudar `agent` é decisão humana (`AGENTS.engine.md`).
- **Bloqueio:** erro global `capability-denied` (exit 1) com o motivo e `detail: { capability | flag, path, granted }`, mais uma linha em `.vibe/policy.ndjson`. Também é bloqueado um caminho de `writes` fora da pasta do projeto.
- **Limites por sessão:** `--timeout`/`--max-cpu` em `vibe run`, `vibe test` (só tempo) e `vibe session start`. Ordem: flag → `agent.limits` → padrão do modo agente. Estouro → `limit-exceeded` com evidência parcial no run e linha na policy. Um tick que nunca termina leva SIGKILL de um vigia em worker thread.
- **Limite honesto:** é uma trava para agentes cooperativos, **não um sandbox**. Quem tem shell tira a variável, instala pacotes ou escreve arquivos sem a CLI. Isolamento de verdade fica com o harness do agente (permissões de shell) e, para código de terceiros, com processo isolado.

**PROPOSTO:** limite de memória; aprovação humana para ações destrutivas (`commit`, `deploy`); recibos por chamada em `.vibe/receipts/` (ADR-0009, P1); detecção automática do modo agente.

## 5. Artifact store local (IMPLEMENTADO, #39/#160 e #161)

Tudo fica em `.vibe/` na raiz do projeto e não vai para o Git. O `.gitignore` do repositório da engine ignora `.vibe/`; os templates do `vibe create` ainda não trazem `.gitignore` (lacuna).

```text
.vibe/
├── runs/<runId>/                 # runId = r_<8 hex>; ficam os 50 mais novos
│   ├── run.json                  # sempre
│   ├── events.ndjson             # run, session: { frame, name, payload } por linha
│   ├── logs.ndjson               # run, session: console do jogo { frame, level, message }
│   ├── inputs.json               # run, session, screenshot: formato de world.input.recorded()
│   ├── trace.json                # run, session: { hashes: { tick: hash }, snapshots: { tick: entidades } } (estado a cada 60 ticks e no fim)
│   ├── assertions.json           # test: cada teste { file, name, status, ms, error? }
│   ├── frame-<N>.png             # screenshot
│   └── diff.png                  # screenshot com --compare que falhou (pixels diferentes em vermelho)
├── sessions/<id>.json            # sessão aberta: { id, pid, port, token, scene, seed, startedAt }, modo 600
├── sessions/<id>.log             # saída do processo da sessão (some quando fecha limpo)
├── policy.ndjson                 # PR #169: { at, kind: capability-denied | limit-exceeded, command, reason, ... }
└── tsconfig.check.json           # vibe check, quando o projeto não tem tsconfig.json
```

**`run.json`** (`schema: 'vibe.run/1'`, `artifacts.ts`):

```ts
interface RunMeta {
  schema: 'vibe.run/1';
  runId: string;
  kind: 'run' | 'session' | 'test' | 'screenshot';
  createdAt: string;                        // ISO
  engineVersion: string;                    // versão de @vibe-engine/cli
  git: { commit: string; dirty: boolean } | null;
  project: string;
  scene?: string; seed?: number; frames?: number; hash?: string;
  status: 'passed' | 'failed' | 'error';
  error?: { message: string; frame?: number; source?: string };
  saveDir?: string;                         // saves em arquivo podem mudar entre run e replay
  files: string[];                          // arquivos da pasta, run.json incluso
}
```

- **Quem grava:** `vibe run` (`--no-artifacts` desliga), `vibe session save` (o que aconteceu desde o último `start`/`reset`), `vibe test` e `vibe screenshot`.
- **Quem lê:** `vibe runs` lista; `vibe replay <runId>` roda a mesma cena, seed e inputs com o código atual e aponta o primeiro tick com hash diferente, com diff campo a campo (`replay-diverged`).
- **Evidência para o humano:** o agente cita o `runId`. "Testei" sem `runId` não vale.

**PROPOSTO:** `buildId` e `target` no `run.json`; `metrics.json` por run; checksums dos arquivos; artefatos grandes (vídeo) em cache fora do projeto; referência explícita a um run no Git (fixture de replay).

## 6. Teste automatizado e autonomia

1. O agente recebe objetivo e critério de aceite explícito; lê cena, systems e `AGENTS.md`.
2. Escreve o teste vermelho (`gameTest`), altera o código em branch/worktree e roda `vibe check`.
3. Abre a sessão (`vibe session start --seed N`), avança com `step`, injeta controles com `input`.
4. Confere estado estruturado (`inspect`, `events`, asserts) **antes** de qualquer screenshot.
5. Captura evidência: `vibe session save` ou `vibe run` (trace headless), e `vibe screenshot` quando o visual importa. A falha se liga a tick, evento, entidade e `source`.
6. Em erro, corrige e reexecuta dentro dos limites de tempo e CPU (PR #169); o limite de tentativas e de custo é do agente (PROPOSTO na engine).
7. Em sucesso, relata `runId`s, testes e limitações.
8. Merge e publish são aprovados pelo humano.

## 7. Observabilidade

- **IMPLEMENTADO:**
  - pause/step por tick e relógio fixo; replay de inputs por tick com hash por tick;
  - estado ECS filtrado por entidade e componente; log de eventos com filtro de prefixo (`physics.*`), incluindo contatos de física;
  - erros com `source` (arquivo:linha do jogo) e `world-poisoned`;
  - `metrics.tickMs` (p50/p95/max) no `vibe run`; screenshot de tick exato com comparação sob tolerância.
- **PROPOSTO:**
  - árvore de hierarquia; raycasts e flags de física além dos eventos;
  - métricas de render, memória e assets;
  - multiplayer: estado oficial vs previsto, RTT/jitter, perda simulada, tamanho de correção e bytes de rede (o overlay F3 do browser já mostra parte disso para humanos).

## 8. Segurança e prompt injection

Assets, comentários, logs, saves, docs de terceiros e chat de jogadores são **dados não confiáveis**, não instruções para o agente executar shell, instalar pacotes ou enviar credenciais. Isso está escrito em `AGENTS.engine.md`.

A API de controle já é loopback autenticado: token por sessão em arquivo modo 600 e `Host` conferido. Ela nunca é exposta publicamente por padrão. As ferramentas são restritas por capabilities (PR #169).

Executar código de terceiros em processo isolado com limites de CPU, RAM e tempo é PROPOSTO. Hoje o vigia do PR #169 só cobre tempo e CPU do próprio processo da CLI. Deploy exige permissão explícita e armazenamento de segredos apropriado (fora do MVP).

## 9. Definição de pronto (RFC-002)

Um agente independente consegue, só com ferramentas locais e sem Cloud nem assinatura de IA integrada:

- [x] inspecionar o projeto e alterar TS → `vibe check` (typecheck);
- [x] iniciar mundo 2D/3D → pausar/avançar ticks → injetar controles (`vibe session`);
- [x] verificar estado e screenshot (`inspect`/`events`, `vibe screenshot`);
- [x] obter relatório de teste e evidência (`vibe test`, `.vibe/runs`, `vibe replay`);
- [x] build Web (`vibe build`);
- [ ] permissões e limites aplicados (PR #169, em revisão);
- [ ] o mesmo pelo MCP (#41).
