# RFC-003 — Runtime Control Protocol & Test Harness

**Status:** ACEITO em parte (2026-12-01, #4). **Implementado e descrito aqui:** envelope da CLI (`vibe.cli/1`) e códigos de erro fechados por comando; transporte da sessão (HTTP em loopback com token); semântica de `step(N)`; input, `query`/`inspect`/`events`/`state`; test harness (`gameTest`, `vibe test`); artefatos, replay e screenshot. **Continua PROPOSTO** (marcado em cada seção): `events.subscribe` em stream, `trace.start/stop`, `runtime.metrics`, `session screenshot`, capability handshake, cancelamento e rate limit, `vibe dev` hospedando sessão e o adaptador MCP (#41).

## Operações mínimas

| Método | Payload | Resposta | Hoje |
|---|---|---|---|
| `session.start` | project, target, scene, seed, mode | sessionId, capabilities, version | `vibe session start [--scene] [--seed] [--save-dir] [--idle]` → `status` + `log`; sem `capabilities`/`version` (PROPOSTO) |
| `session.pause/resume/stop` | sessionId | ack/status | `vibe session pause/resume/stop` |
| `session.step` | sessionId, frames | newFrame, simTimeMs | `vibe session step [N]` (ver "Semântica de `step(N)`") |
| `session.reset` | sessionId, seed? | frame=0, metadata | `vibe session reset [--seed] [--scene]` |
| `scene.load` | sessionId, sceneId | scene metadata, entity count | é `reset --scene` |
| `entity.query` | filter, limit/cursor | stable entity IDs | `vibe session query --with --limit --cursor` |
| `entity.inspect` | entityId, components[] | typed state snapshot | `vibe session inspect <id> [--components]` |
| `events.subscribe` | categories, sinceTick | event channel | PROPOSTO; hoje consulta: `vibe session events --since --filter` |
| `input.send` | player, action, value, atFrame | accepted/rejected | `vibe session input <ação> <valor> [--at] [--player] [--press] [--frames]` |
| `input.schedule` | sequence of controls | inputSequenceId | `vibe session input --file` (sem id de sequência) |
| `render.capture` | camera, size, format | artifact ID | `vibe screenshot` (fora da sessão); `session screenshot` PROPOSTO |
| `trace.start/stop` | sessionId, filters | trace ID/summary | PROPOSTO; hoje `vibe session save` grava o run com `trace.json` |
| `runtime.metrics` | window, filters | CPU, tick, render, net stats | PROPOSTO |
| `replay.run` | trace ID, seed, target | differences/assert results | `vibe replay <runId>` |

## Envelope e versionamento

**Implementado (ADR-0009, #31–#34).** Há dois envelopes, um em cada ponta: o da CLI, que é o contrato dos agentes, e o do fio entre a CLI e o processo da sessão. O agente só vê o primeiro.

### Saída da CLI: `vibe.cli/1`

Todo comando aceita `--json` e escreve **um** objeto JSON no stdout, com ou sem erro (`packages/cli/src/main.ts`):

```ts
// sucesso: os campos de `output` do comando vêm no topo, sem `result` aninhado
type CliOk = { schema: 'vibe.cli/1'; command: string /* 'session step' */; [campo: string]: unknown };
// erro: sem `command`
type CliFail = { schema: 'vibe.cli/1'; error: CliErrorBody };
type CliErrorBody = {
  code: string;       // da lista fechada do comando (ver "Códigos de erro")
  message: string;    // uma frase para humanos
  expected?: string;  // o que o comando esperava ('integer >= 0', 'true | false')
  detail?: unknown;   // tipado por código ({ scenes: [...] }, { frame }, { open: [...] })
  hint?: string;      // próximo comando a tentar
  source?: string;    // 'src/scenes/arena.scene.ts:12' quando o erro vem do jogo
};
```

Sem `--json`, a saída é texto para humanos no stdout e o erro vai para o stderr (`error <code>: <message>`, mais `at <source>` e `hint:`).

**Exit codes:** `0` ok; `1` erro do comando (qualquer código menos os dois seguintes); `2` uso errado (`usage` ou `unknown-command`, venha do parse de flags ou da validação dentro do comando). `vibe test` sai com `1` e `tests-failed` quando um teste falha.

Os campos de cada comando estão no próprio registro (`output` em `defineCommand`, `packages/cli/src/registry.ts`) e saem em `vibe help <comando> --json` e `vibe help --tree --json`. O futuro adaptador MCP (#41) sai do mesmo registro.

### Fio da sessão: protocolo v1

Entre `vibe session <verbo>` e o processo da sessão (`session.ts` → `session-daemon.ts`), um `POST /rpc` por chamada:

```ts
type Request = {
  protocolVersion: 1;
  requestId: string;              // randomUUID() da CLI; ecoado na resposta
  method: string;                 // o verbo: 'step', 'input', 'inspect', ...
  payload?: Record<string, unknown>; // flags do comando ({ frames: 60, revision: 4 })
};
type Response = {
  requestId: string | null;       // null se o corpo nem tinha requestId
  ok: boolean;
  result?: object;                // sempre com session, frame e revision
  error?: CliErrorBody;           // o mesmo formato da CLI, repassado sem mudança
};
```

Diferenças do envelope proposto antes: não há `sessionId` no envelope (um processo = uma sessão; quem escolhe a sessão é a CLI, pelo arquivo em `.vibe/sessions/`); o erro tem `expected`, `detail`, `hint` e `source` em vez de `hints[]`. O corpo tem no máximo 1 MiB.

### Versionamento

- **`vibe.cli/<N>`** (saída da CLI) e **`vibe.run/<N>`** (`run.json` dos artefatos) são versões de schema, separadas da versão do pacote. Dentro de um `N`, só se **acrescenta**: campo novo de saída, flag nova opcional, código de erro novo num comando. Renomear ou tirar campo, mudar tipo ou significado de um campo, ou trocar o código de um erro já documentado sobe o `N`.
- **`protocolVersion`** (fio da sessão) é verificado por igualdade: diferente → `protocol-mismatch` (HTTP 400), com o hint de parar e abrir a sessão de novo. Como a CLI e o processo da sessão vêm do mesmo pacote, isso só acontece quando a engine foi atualizada com uma sessão aberta; não há negociação.
- **PROPOSTO:** capability handshake no `session start` (lista de métodos e limites que a sessão aceita) e teste de snapshot da saída `--json` de cada comando (ADR-0009, "Consequências").

Requisitos ainda **PROPOSTOS** do desenho original: cancelamento de chamada em andamento, rate limit, logs redigidos e validação por schema declarado (hoje cada método valida o próprio payload à mão). Timeout existe só do lado da CLI (60 s por chamada; 60 s para a sessão subir). `step`/`resume` só existem em sessão local: o servidor de multiplayer não expõe esse protocolo.

## Códigos de erro

**Implementado.** `code` nunca é texto livre: cada comando declara em `errors` (no registro) a lista fechada dos códigos que pode devolver, com uma frase de quando acontece. `vibe help <comando> --json` devolve essa lista já somada aos globais. O agente pode ramificar pelo `code`; `message` e `hint` são para ler.

- **Globais** (valem em qualquer comando, `GLOBAL_ERRORS`): `unknown-command` (exit 2), `usage` (flag desconhecida, tipo errado, argumento faltando ou valor fora da faixa; exit 2), `internal` (bug da CLI: qualquer exceção que não seja `CliError` vira `internal`, com hint para reportar).
- **Projeto** (`PROJECT_ERRORS`, nos comandos que carregam o projeto): `config-not-found`, `config-invalid`, `module-failed`, `scene-invalid`, `duplicate-id`, `asset-invalid`.
- **Sessão** (`SESSION_ERRORS`, em todo `vibe session <verbo>` menos `list`): `session-not-found` (nenhuma aberta, id errado, ou várias abertas sem `--session`; `detail.open` lista as abertas), `session-unreachable` (processo morto, não responde em 60 s ou não subiu), `session-unauthorized` (token não bate; HTTP 401), `protocol-mismatch` (CLI e sessão de versões diferentes; HTTP 400).
- **Por verbo:** `step` → `session-running`, `session-revision-stale`, `world-error`; `reset` → `scene-not-found`, `session-revision-stale`, `world-error`; `resume` → `session-revision-stale`; `input` → `input-invalid` (ação desconhecida, valor do tipo errado, tick no passado, arquivo ruim; `detail.actions` lista as ações), `session-revision-stale`; `inspect` → `entity-not-found` (`detail.entities` traz até 20 ids e o total); `start` → os de projeto, `scene-not-found` e `world-error`.
- **`world-error`** é um erro lançado pelo código do jogo (setup de cena, system, listener). Traz `source` com arquivo e linha do jogo (a primeira linha do stack fora da engine e de `node_modules`, relativa ao projeto) e `detail.frame`. Depois dele o World fica envenenado: todo `step` seguinte falha de novo até `reset` (ver "Semântica de `step(N)`").

**Como o erro atravessa o fio:** o processo da sessão lança `CliError`; o daemon devolve `{ ok: false, error }` com HTTP 200 (erro do comando) ou 400/401 (erro do protocolo); a CLI reconstrói o mesmo `CliError` com os mesmos campos, então o agente vê o mesmo JSON que veria se o comando rodasse no próprio processo. Resposta sem `error` (ex.: 404 de rota errada) vira `internal` com o status HTTP na mensagem.

**Limite atual:** a lista é fechada por convenção e por teste (`cli.test.ts`, "error codes"; `session.test.ts`, "closed list"), não por checagem em tempo de execução: um código novo lançado sem ser declarado passa. **PROPOSTO:** o `main` trocar código não declarado por `internal` em desenvolvimento, e `detail` com tipo declarado por código no registro (hoje só a descrição).

## Transporte

**Decisão (implementada em #157):** HTTP em `127.0.0.1`, um `POST /rpc` por chamada, com token Bearer. Cada sessão é um processo Node separado do terminal; os comandos `vibe session <verbo>` são processos curtos que acham a sessão por arquivo, fazem uma chamada e saem.

**Por que não stdio:** stdio exige que quem chama seja dono do processo durante toda a sessão. O agente roda comandos de shell curtos (ADR-0009): `vibe session step 60` termina, e a sessão precisa continuar viva entre um comando e outro, com o estado no processo. Um pai segurando o stdio do filho morreria com o primeiro comando.

**Por que não IPC (socket Unix / named pipe):** muda por sistema (caminho de socket no macOS/Linux, `\\.\pipe\` no Windows, limites de tamanho de caminho), e o `fetch` do Node não fala socket Unix sem dependência ou `undici` direto. Loopback é igual nos três sistemas, usa só `node:http` e `fetch`, dá para depurar com `curl`, e é o mesmo transporte que o preview no browser e o `vibe dev` vão usar para hospedar sessão (PROPOSTO). O canal IPC do Node existe, mas só na subida: o filho avisa `ready` (ou o erro de setup) e o pai desconecta.

**Por que não WebSocket:** nenhum comando de hoje precisa de push; `events --since` é consulta. Um stream (`events.subscribe`, logs ao vivo) entra como rota nova no mesmo servidor quando for preciso (PROPOSTO), sem trocar o transporte.

**Segurança.** Loopback não é privado: qualquer processo da máquina e qualquer página aberta no browser alcançam a porta. Por isso:
- escuta só em `127.0.0.1`, porta livre escolhida pelo sistema (`listen(0)`);
- token de 24 bytes aleatórios (48 hex) por sessão, comparado em tempo constante (`timingSafeEqual`); sem token ou errado → 401 `session-unauthorized`;
- `Host` precisa ser exatamente `127.0.0.1:<porta>`, senão 404: uma página de outro site que resolve o próprio domínio para 127.0.0.1 (DNS rebinding) manda outro `Host`;
- só `POST /rpc`; qualquer outra rota ou método → 404 sem corpo útil;
- corpo de no máximo 1 MiB (acima disso a conexão é cortada);
- porta, pid e token ficam em `.vibe/sessions/<id>.json` com modo 600 (só o usuário lê); `vibe session list` nunca mostra token nem porta;
- o processo da sessão roda o código do próprio projeto com as permissões do usuário, como `vibe run`. Nenhum método do protocolo recebe caminho de arquivo: `session save` grava em `.vibe/runs/`, e `input --file` é lido pela CLI, não pela sessão. Exceção: `--save-dir` do `start` é resolvido a partir da raiz, mas não é confinado a ela (`../x` ou caminho absoluto funcionam); **PROPOSTO:** recusar caminho fora do projeto.

**Ciclo de vida.**
1. `vibe session start` cria o id (`s_` + 6 hex), abre `.vibe/sessions/<id>.log` e sobe `session-daemon` com `detached: true` (stdout e stderr do jogo vão para o log). Espera até 60 s pelo `ready` pelo canal IPC; se o filho sai antes ou manda erro, o `start` falha com o erro do setup (ex.: `world-error` com `source`) ou `session-unreachable`, apontando o log.
2. O daemon carrega o projeto, monta o World parado no tick 0, começa a escutar e só então grava o arquivo da sessão (quem acha o arquivo acha uma sessão pronta). O `start` devolve o `status`.
3. Cada chamada autenticada adia o fechamento por inatividade (`--idle`, padrão 30 min).
4. `stop` responde primeiro e depois encerra: fecha o host, apaga o `.json` e o `.log` e sai. Inatividade, `SIGTERM` e `SIGINT` fazem o mesmo. Se o processo morre de outro jeito, o `.log` fica para diagnóstico e o `.json` órfão é apagado pelo próximo comando que listar as sessões (`process.kill(pid, 0)` falha).
5. Com uma só sessão aberta no projeto, `--session` é opcional; com várias, é obrigatório (`session-not-found` lista as abertas).

## Semântica de `step(N)` em sessão pausada

**Implementado** (`session-host.ts`; provado em `packages/cli/test/session.test.ts`, testes "step(60) advances exactly 60 ticks" e "step(N) on a paused session").

`vibe session step [N]` → método `step` com `{ frames: N, revision? }`:

1. **Pré-condições.** A sessão nasce pausada no tick 0 e volta a pausar com `pause` ou com um erro durante o `resume`. Rodando em tempo real → `session-running`, nada acontece. `N` é inteiro `>= 0`, padrão 1; outro valor → `usage`. Com `revision` diferente da atual → `session-revision-stale`, nada acontece.
2. **N ticks fixos, sem relógio.** São N chamadas de `world.step(1)`. Cada tick: amostra o input agendado para aquele tick, roda a UI, os stages `fixedUpdate` → física → `postPhysics` → `update`, soma 1 em `frame` e troca de cena no fim, se pedida. `dt` é sempre `1 / tickRate`; o tempo da máquina não entra. `step(60)` é o mesmo que `vibe run --frames 60` com a mesma seed e os mesmos inputs, com o mesmo hash.
3. **`frame` sempre anda N.** Pause do jogo (`world.pause()`, menu) ou hit stop congelam os stages de simulação, mas o tick conta: `frame` final = `frame` inicial + N. `frame` é o número de ticks já simulados; o próximo tick a rodar é o de índice `frame` (é ali que cai um `input` sem `--at`).
4. **Resposta.** O `status` depois do último tick (`frame`, `simTimeMs = frame × 1000 / tickRate`, `hash`, `revision`...), mais `stepped: N` e `events`: quantos eventos de cada nome saíram nesses ticks. Os eventos completos entram no log da sessão (`events`).
5. **Revision.** Um `step(N)` bem-sucedido sobe a `revision` em 1, não em N. `step(0)` não roda tick nenhum mas também sobe a `revision` (conta como mudança).
6. **Erro no meio.** Se um system ou listener lança no tick k, os ticks antes de k ficam aplicados, `frame` para em k (o tick k não terminou), a `revision` sobe e a resposta é só o erro `world-error` com `source` e `detail.frame`. Os eventos do tick k não entram no log. O World fica envenenado: todo `step` seguinte falha (`world-poisoned`) até `vibe session reset`. `status.error` guarda `{ frame, message, source }`.
7. **Limite:** se uma troca de cena no meio do `step(N)` vai para uma cena com `setup` async, o tick seguinte falha com `world-error` ("still loading"), porque a sessão não espera `world.ready()` entre ticks (o `vibe run` também não). **PROPOSTO:** esperar o setup e seguir.

`resume` roda o mesmo `step(1)` num `setInterval` de `1000 / tickRate` ms, subindo a `revision` a cada tick; só `step` garante a contagem exata.

## Observação: `inspect`, `query`, `events`, `state`

**Implementado.** Leituras não mudam nada, não sobem a `revision`, não aceitam `--revision` e funcionam com a sessão rodando (leem o tick corrente). Toda resposta traz `session`, `frame` e `revision`, para o agente saber de que estado a leitura veio.

- **`inspect <entidade> [--components A,B]`:** valores dos componentes no fim do último tick completo, como JSON (o mesmo snapshot de `world.observe`), mais `hidden`. Componente pedido que a entidade não tem é ignorado. Id inexistente → `entity-not-found`.
- **`query [--with A,B] [--limit 50] [--cursor c]`:** ids em ordem de spawn das entidades que têm **todos** os componentes, com a lista de componentes de cada uma, `total` e `next` (`null` no fim). O cursor é um deslocamento: se a `revision` mudou entre duas páginas, o resultado pode pular ou repetir entidades; refaça a consulta do início.
- **`events [--since T] [--filter a,b.*] [--limit 100]`:** o log da sessão guarda todo evento emitido em cada tick (eventos do jogo, contatos de física...) com `{ frame, name, payload }`, em ordem de emissão. `since` é inclusivo; `filter` casa o nome exato ou o prefixo antes de `*`; `limit` devolve os **mais novos**; `total` conta todos os que casam. Guarda os últimos 5000 eventos; `oldest` diz o tick mais antigo ainda no log. `reset` limpa o log. Não é stream: o agente consulta com `--since` (**PROPOSTO:** `events.subscribe`).
- **`state [--inputs 20]`:** cena, estados ativos, resources (`inspect()` de cada um) e as últimas mudanças de input gravadas, no formato de `vibe run --inputs`.
- **`status`:** cabeçalho, cena, seed, `running`, `simTimeMs`, `tickRate`, `hash`, número de entidades e o último erro.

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

**Implementado (#31, #32, #33, #34):** `vibe session start` sobe a sessão (ver "Transporte"); `step`, `pause`, `resume`, `reset`, `input` (valor agendado por tick, `--press`, `--frames` segura e solta, `--at`, `--file` no formato de `world.input.recorded()`), `query`, `inspect`, `events`, `state`, `save` e `stop`. Toda resposta traz `frame` e `revision`; `--revision` antiga em comando que muda o estado (`step`, `resume`, `reset`, `input`) falha com `session-revision-stale`. A mesma sequência de inputs dá o mesmo hash do `vibe run --inputs`.

Diferenças do ADR-0009: o id da sessão é `--session <id>` (opcional quando só há uma aberta), não posicional; o arquivo é `.vibe/sessions/<id>.json`, não `.vibe/session`; não há `scene.load` separado (é `reset --scene`); `vibe dev` ainda não hospeda sessão; `vibe session screenshot` e métricas ainda não (screenshot, replay e `run.json` existem fora da sessão: #37, #38, #39).

## Test artifacts

`run.json` com runId, timestamp, engineVersion, gitCommit, buildId, target, seed e status; `events.ndjson` com ticks; `logs.ndjson` e `metrics.json`; screenshot PNG para headful; `inputs.trace`/replay; `assertions.json` com mensagens e links; vídeo opcional. Todo artefato é ref por ID e hash; não misturar dados privados/segredos. Git armazena só o necessário, grandes artefatos em cache ou storage.

**Implementado (#37, #39):** `vibe run`, `vibe test` e `vibe session save` gravam `.vibe/runs/<runId>/` (fora do Git; ficam os 50 mais novos): `run.json` (`schema: vibe.run/1`, runId, kind `run | session | test`, createdAt, engineVersion, `git: { commit, dirty }`, cena, seed, frames, hash, status `passed | failed | error`, erro com tick e source, lista de arquivos), `events.ndjson`, `logs.ndjson` (console do jogo durante o run, com o tick), `inputs.json` (formato de `world.input.recorded()`), `trace.json` (hash do estado em cada tick e o estado inteiro a cada 60 ticks e no fim) e `assertions.json` (resultado de cada teste do `vibe test`). `vibe runs` lista; `vibe run --no-artifacts` não grava. `vibe replay <runId>` roda a mesma cena, seed e inputs com o código atual e compara o hash de cada tick: igual → `same: true`; diferente → `replay-diverged` com `firstDivergentFrame`, o estado comparado no primeiro snapshot a partir dali (`comparedAt`), as diferenças campo a campo (`{ entity, component, path, recorded, now }`) e o primeiro evento diferente. Ainda não: `buildId`, métricas por run.

**Implementado (#38):** `vibe screenshot [--scene] [--seed] [--frames N] [--inputs file] [--out file.png]` sobe o Vite com o plugin da engine numa porta livre e abre a página num Chromium sem janela (Playwright, autorizado em 2026-12-01; dependência do projeto ou devDependency da CLI no monorepo, com o navegador baixado por `playwright install chromium`). A página roda em **modo agente** (`?vibe-agent&scene=&seed=`, `bootGame({ agent })`): sem relógio (`startGame({ manual: true })`), sem teclado, sem rede e com saves em memória; `__vibe.advance(n)` avança exatamente n ticks e `__vibe.settle()` espera o renderer (`WebRenderer.ready()`, ex.: shaders do Babylon compilados) e o frame chegar à tela. A captura usa `animations: 'disabled'` (transições e entradas da UI no estado final), então o mesmo estado dá a mesma imagem. O hash devolvido é o do World no browser e bate com o `vibe run` (teste). `--compare ref.png` compara pixel a pixel (`--threshold` por canal, padrão 24; `--tolerance` fração de pixels, padrão 0,001) e falha com `screenshot-mismatch` e `diff.png` (pixels diferentes em vermelho); `--update` grava a referência. O PNG fica em `.vibe/runs/<runId>/` (`kind: screenshot`). Multiplayer: captura a cena local, sem servidor. Ainda não: `vibe session screenshot` (a sessão é headless), vídeo.

**Limites do determinismo (o replay só vale dentro deles):** mesmo código de engine e mesmas dependências (Rapier fixo por versão; o spike #7 deu o mesmo hash em macOS arm64 e Linux x86_64); o jogo não usa `Math.random`, `Date.now`, `performance.now` nem timers na simulação (use `ctx.random` e `ctx.time`); setup de cena assíncrono que depende de rede ou disco pode mudar; saves em arquivo (`--save-dir`) mudam entre runs (o replay avisa em `warnings`); ações de input `local` não são gravadas; uma sessão gravada com `session save` cobre só o que aconteceu desde o último `start`/`reset`.

## Critérios de aceite

- [x] Mesma seed e inputs reproduzem o mesmo hash por tick; mudança de mecânica dá `replay-diverged` com o primeiro tick e o campo diferentes (`replay.test.ts`).
- [x] `step(60)` avança exatamente 60 fixed ticks em sessão pausada (`session.test.ts`).
- [x] Envelope e códigos de erro definidos e testados (`cli.test.ts`, `session.test.ts`).
- [x] Transporte decidido com justificativa (loopback autenticado, seção "Transporte").
- [x] Artefatos acessíveis para revisão (`.vibe/runs/<runId>/`, `vibe runs`).
- [x] Screenshot só exigido quando há backend gráfico (`vibe screenshot`; os testes headless não precisam).
- [ ] CLI e MCP devolvem o mesmo estado (PROPOSTO, depende do adaptador #41).
- [ ] Protocolo não acessa arquivos fora do escopo: nenhum método recebe caminho, mas `--save-dir` ainda não é confinado ao projeto (ver "Transporte").
