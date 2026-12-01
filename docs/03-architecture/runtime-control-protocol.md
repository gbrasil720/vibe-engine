# RFC-003 — Runtime Control Protocol & Test Harness

**Status:** PROPOSTO. Contrato transport-agnostic para operar mundos locais/servidores, tanto por CLI quanto MCP/preview; decidir na implementação se stdio, IPC ou WebSocket loopback autenticado são preferíveis por cenário.

## Operações mínimas

| Método | Payload | Resposta |
|---|---|---|
| `session.start` | project, target, scene, seed, mode | sessionId, capabilities, version |
| `session.pause/resume/stop` | sessionId | ack/status |
| `session.step` | sessionId, frames | newFrame, simTimeMs |
| `session.reset` | sessionId, seed? | frame=0, metadata |
| `scene.load` | sessionId, sceneId | scene metadata, entity count |
| `entity.query` | filter, limit/cursor | stable entity IDs |
| `entity.inspect` | entityId, components[] | typed state snapshot |
| `events.subscribe` | categories, sinceTick | event channel |
| `input.send` | player, action, value, atFrame | accepted/rejected |
| `input.schedule` | sequence of controls | inputSequenceId |
| `render.capture` | camera, size, format | artifact ID |
| `trace.start/stop` | sessionId, filters | trace ID/summary |
| `runtime.metrics` | window, filters | CPU, tick, render, net stats |
| `replay.run` | trace ID, seed, target | differences/assert results |

## Envelope e versionamento

```ts
type Request<T> = {
  protocolVersion: 1;
  requestId: string;
  sessionId?: string;
  method: string;
  payload: T;
};
type Response<T> = {
  requestId: string;
  ok: boolean;
  result?: T;
  error?: { code: string; message: string; hints?: string[] };
};
```

Requisitos: ids únicos, timeout e cancellation, schema validation, rate-limits, capability handshake, limite de payload, logs redigidos, sync por tick, decodificação de types e compatibilidade versionada. `advance/step` só permitido em sessão local de teste ou onde explicitamente suportado; não congelar servidores públicos com método de debug.

## Semântica do teste

Duas classes: **headless deterministic** (rápido, simulação, estado, física, sem screenshot) e **visual headful** (browser/renderer, captura pixel, interação real). O Test Runner decide adaptador, combina evidências e inclui asserts de side effects e UI quando necessário.

```ts
// API imaginada, ainda inexistente
import { gameTest } from '@vibe-engine/engine/test';
gameTest('player jumps and lands', async ({ game }) => {
  await game.start({ scene: 'arena', seed: 7, headless: true });
  await game.input('player', 'jump', 1);
  await game.step(20);
  const mid = await game.entity('player').get('Transform3D.position');
  expect(mid[1]).toBeGreaterThan(1);
  await game.step(120);
  await game.expectEntity('player').toBeGrounded();
});
```

**Implementado (#36):** `gameTest` vem de `@vibe-engine/cli/test` (não `@vibe-engine/engine/test`), roda sobre `node:test` e usa `node:assert` (sem `expect` próprio). `game` tem `start`, `step`, `until`, `input.set/press/hold`, `entity`, `events` e `world`; os métodos são síncronos, exceto `start`. A falha leva tick, cena, seed, últimos inputs e eventos. `vibe test [filtro] [--name regex]` roda `tests/**/*.test.ts` (um processo por arquivo) e devolve cada teste em `--json`; falha sai com `tests-failed`. `--render`, `--net` e `--perf` ainda não existem.

**Implementado (#31, #32, #33, #34):** `vibe session start` sobe um processo separado do terminal com o World do projeto parado no tick 0. Ele escuta só em `127.0.0.1` (porta livre), exige `Authorization: Bearer <token>` e confere o `Host` (contra DNS rebinding). Porta, pid e token ficam em `.vibe/sessions/<id>.json` (modo 600). O envelope é o desta RFC (`protocolVersion: 1`, `requestId`, `method`, `payload` → `ok`/`result`/`error` com `code`, `message`, `hint`, `source`), corpo de no máximo 1 MiB. Comandos: `start`, `list`, `status`, `step [N]`, `pause`, `resume` (tempo real; erro pausa), `reset [--seed] [--scene]`, `input` (valor agendado por tick, `--press`, `--frames` segura e solta, `--at`, `--file` no formato de `world.input.recorded()`), `query --with A,B` (página com cursor, ordem de spawn), `inspect <entidade>`, `events --since --filter 'physics.*'` (log da sessão com os últimos 5000 eventos, incluindo contatos de física), `state` (cena, estados, resources, últimos inputs) e `stop`. Toda resposta traz `frame` e `revision`; `--revision` antiga em comando que muda o estado falha com `session-revision-stale`. A mesma sequência de inputs dá o mesmo hash do `vibe run --inputs`. Sem chamadas por `--idle` minutos (padrão 30), a sessão fecha sozinha; `stop` encerra o processo e apaga o arquivo.

Diferenças do ADR-0009: o id da sessão é `--session <id>` (opcional quando só há uma aberta), não posicional; não há `scene.load` separado (é `reset --scene`); `vibe dev` ainda não hospeda sessão; `screenshot` (#38), trace/replay (#37), `run.json` (#39) e métricas ainda não.

## Test artifacts

`run.json` com runId, timestamp, engineVersion, gitCommit, buildId, target, seed e status; `events.ndjson` com ticks; `logs.ndjson` e `metrics.json`; screenshot PNG para headful; `inputs.trace`/replay; `assertions.json` com mensagens e links; vídeo opcional. Todo artefato é ref por ID e hash; não misturar dados privados/segredos. Git armazena só o necessário, grandes artefatos em cache ou storage.

**Implementado (#37, #39):** `vibe run`, `vibe test` e `vibe session save` gravam `.vibe/runs/<runId>/` (fora do Git; ficam os 50 mais novos): `run.json` (`schema: vibe.run/1`, runId, kind `run | session | test`, createdAt, engineVersion, `git: { commit, dirty }`, cena, seed, frames, hash, status `passed | failed | error`, erro com tick e source, lista de arquivos), `events.ndjson`, `logs.ndjson` (console do jogo durante o run, com o tick), `inputs.json` (formato de `world.input.recorded()`), `trace.json` (hash do estado em cada tick e o estado inteiro a cada 60 ticks e no fim) e `assertions.json` (resultado de cada teste do `vibe test`). `vibe runs` lista; `vibe run --no-artifacts` não grava. `vibe replay <runId>` roda a mesma cena, seed e inputs com o código atual e compara o hash de cada tick: igual → `same: true`; diferente → `replay-diverged` com `firstDivergentFrame`, o estado comparado no primeiro snapshot a partir dali (`comparedAt`), as diferenças campo a campo (`{ entity, component, path, recorded, now }`) e o primeiro evento diferente. Ainda não: `buildId`, métricas por run.

**Implementado (#38):** `vibe screenshot [--scene] [--seed] [--frames N] [--inputs file] [--out file.png]` sobe o Vite com o plugin da engine numa porta livre e abre a página num Chromium sem janela (Playwright, autorizado em 2026-12-01; dependência do projeto ou devDependency da CLI no monorepo, com o navegador baixado por `playwright install chromium`). A página roda em **modo agente** (`?vibe-agent&scene=&seed=`, `bootGame({ agent })`): sem relógio (`startGame({ manual: true })`), sem teclado, sem rede e com saves em memória; `__vibe.advance(n)` avança exatamente n ticks e `__vibe.settle()` espera o renderer (`WebRenderer.ready()`, ex.: shaders do Babylon compilados) e o frame chegar à tela. A captura usa `animations: 'disabled'` (transições e entradas da UI no estado final), então o mesmo estado dá a mesma imagem. O hash devolvido é o do World no browser e bate com o `vibe run` (teste). `--compare ref.png` compara pixel a pixel (`--threshold` por canal, padrão 24; `--tolerance` fração de pixels, padrão 0,001) e falha com `screenshot-mismatch` e `diff.png` (pixels diferentes em vermelho); `--update` grava a referência. O PNG fica em `.vibe/runs/<runId>/` (`kind: screenshot`). Multiplayer: captura a cena local, sem servidor. Ainda não: `vibe session screenshot` (a sessão é headless), vídeo.

**Limites do determinismo (o replay só vale dentro deles):** mesmo código de engine e mesmas dependências (Rapier fixo por versão; o spike #7 deu o mesmo hash em macOS arm64 e Linux x86_64); o jogo não usa `Math.random`, `Date.now`, `performance.now` nem timers na simulação (use `ctx.random` e `ctx.time`); setup de cena assíncrono que depende de rede ou disco pode mudar; saves em arquivo (`--save-dir`) mudam entre runs (o replay avisa em `warnings`); ações de input `local` não são gravadas; uma sessão gravada com `session save` cobre só o que aconteceu desde o último `start`/`reset`.

## Critérios de aceite

Teste com mesma seed/input reproduz snapshots equivalentes conforme contrato; diferença com alteração de mecânica produz falha específica. CLI e MCP devolvem o mesmo estado; protocolo não permite acesso a arquivos fora de escopo; `step(60)` avança exatamente 60 fixed ticks em sessão pausada; artifacts acessíveis para revisão; screenshot só requerido quando existe backend gráfico.
