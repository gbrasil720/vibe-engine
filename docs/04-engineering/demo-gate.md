# Demo gate da Fase 2 — agente altera → testa → falha → corrige → reexecuta (#44)

Roteiro reproduzível do loop do agente sobre um template real (`templates/platformer-2d`), **só pela CLI** (`vibe … --json`), headless, sem UI desktop nem browser.

**O que isto é, e o que não é:** o "agente" aqui é um script determinístico (`scripts/demo-gate.ts`) que executa os mesmos comandos que um agente externo executaria e lê o mesmo JSON. Não é um LLM decidindo sozinho. A demo prova que o toolchain entrega a um agente tudo de que ele precisa para achar e corrigir uma regressão de gameplay: falha com tick/inputs/eventos, replay com diferença por campo, sessão viva inspecionável, `vibe check` com typecheck e artifacts por run. O gate "agente externo finaliza uma alteração de gameplay" (development-plan, Fase 2) continua dependendo de um agente de verdade usando estes comandos (ou o MCP, #41).

## Como rodar

```bash
pnpm install
pnpm demo:gate                                   # imprime cada passo com o comando e trechos do JSON
node scripts/demo-gate.ts --evidence <pasta>     # e grava a evidência (formato de docs/04-engineering/demo-gate/)
```

O script copia o template para `.demo-gate-*/` na raiz do repo (no `.gitignore`; o `node_modules` do template entra por symlink para `@vibe-engine/*` resolver), roda o loop e apaga a cópia. Leva ~5 s.

Para não apodrecer: `packages/cli/test/demo-gate.test.ts` roda o mesmo loop no `pnpm check` e exige a sequência de exit codes (referência 0 → test 1 → replay 1 → check 0 → test 0 → replay 0); o CI roda o script de novo e publica a evidência como artifact `demo-gate-evidence`. Se o template mudar a linha editada, o script falha dizendo isso.

## Roteiro

| Passo | O agente faz | Comando |
|---|---|---|
| 0 | Grava um run de referência antes de mexer (toque curto no pulo: aperta no tick 40, solta no 43) | `vibe run --headless --scene level-1 --frames 90 --inputs jump-tap.json --json` |
| 1 | Altera o código: em `src/systems/player-controller.system.ts`, o corte do pulo variável passa a valer só caindo (`velocity.y < 0` → `> 0`), uma regressão típica de refactor | edição de arquivo |
| 2 | Testa; falha com tick, cena, seed, últimos inputs e eventos | `vibe test jump --json` (exit 1, `tests-failed`) |
| 3 | Reexecuta o run de referência com o código novo: primeiro tick diferente e diff por campo | `vibe replay <runId> --json` (exit 1, `replay-diverged`) |
| 3b | Abre uma sessão viva e reproduz o toque tick a tick para ver a velocidade | `vibe session start/step/input/inspect/events/stop --json` |
| 4 | Corrige (volta a condição) | edição de arquivo |
| 5 | Reexecuta: typecheck + carga das cenas, testes, replay | `vibe check --json`, `vibe test jump --json`, `vibe replay <runId> --json` (todos exit 0) |

## Saída real (run de 01/12/2026, commit `dd43877`)

Trechos de [`demo-gate/output.txt`](demo-gate/output.txt); o JSON completo de cada comando está em [`demo-gate/transcript.json`](demo-gate/transcript.json).

**0. Referência** — `r_350d0c76`, hash `65a94fbe`, 1 `player.jumped`.

**2. `vibe test jump --json` falha** (run `r_f6fc6245`, [`assertions.json`](demo-gate/r_f6fc6245/assertions.json)):

```
error.code: tests-failed
failed test: tapping jump cuts it short (variable jump)
error: short hop, got 59.8 px
  at tick 46 (scene level-1, seed 1)
  last inputs: jump=true@6, jump=false@9
  last events: player.jumped@6, audio.played@6, particles.burst@6, physics.collision-exit@8, physics.collision-enter@44
```

O teste `full jump reaches v²/2g …` continua passando: a regressão só aparece quando o jogador solta o botão subindo.

**3. `vibe replay r_350d0c76 --json` diverge:**

```
message: state differs from tick 44: player Transform2D.y was 158.04078674316406, now 108.62837219238281
firstDivergentFrame: 44   comparedAt: 60
diff: player Transform2D.y 158.04 → 108.63; player RigidBody2D.velocity.y 193.42 → -30; gun Transform2D.y 159.91 → 114.22
```

Tick 44 é o primeiro depois de soltar o pulo (tick 43): o corte não aconteceu e o player ainda sobe no tick 60.

**3b. Sessão viva** — depois de `session step 40`, `session input jump true --frames 3` e `session step 4`:

```
session inspect player --components RigidBody2D,Player → tick 44, RigidBody2D.velocity.y = -270
esperado com o corte: ≈ -330 × 0.45 = -148.5 (menos a gravidade) → soltar não fez nada
session events --filter player.jumped → [{ frame: 40, payload: { x: 0, y: -330 } }]
```

**5. Depois da correção:** `vibe check` → `ok: true`, `typecheck: ok`; `vibe test jump` → 2/2 (run `r_a19c54cd`); `vibe replay r_350d0c76` → `same: true`, hash `65a94fbe` igual ao da referência.

## Evidência versionada

[`demo-gate/`](demo-gate/) (≈ 16 KB): `run.json` dos três runs, `inputs.json` e `events.ndjson` do run de referência, `assertions.json` dos dois `vibe test`, a saída do script e a transcrição JSON. `trace.json` e `logs.ndjson` ficam de fora (são regerados por `pnpm demo:gate --evidence`). O `git.dirty: false` nos `run.json` é do checkout da engine: a cópia editada fica fora do Git.

Os runIds mudam a cada execução; tick, mensagens, diff e hashes são determinísticos (mesma seed e inputs).
