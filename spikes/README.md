# Spikes (descartáveis)

Protótipos para decidir renderer e física (issues #5, #6, #7). **Não são a engine** e não seguem as convenções de `packages/`. Serão apagados quando o ADR correspondente for escrito.

- `2d/`: PixiJS + Rapier 2D (build deterministic)
- `3d/`: Babylon.js + Rapier 3D (build deterministic)

Cada spike tem a mesma forma: `src/sim.ts` (simulação sem DOM), `src/headless.ts` (roda no Node e imprime hash do estado) e `src/main.ts` (render no browser com a mesma simulação).

## Determinismo (#7)

`node scripts/determinism.ts --runs 5` roda os dois spikes (e duas cenas de template pelo World da engine) N vezes no Node e N vezes num Chromium sem janela, e compara os hashes. Precisa do Chromium do Playwright: `pnpm --filter @vibe-engine/cli exec playwright install chromium`.

Medido em macOS 27.2.1 arm64, Node 24.18.0, Chromium 159.0.8154.6, 600 ticks, 5 execuções em cada: `spike-2d` = `ba411ebd`, `spike-3d` = `745ddbc5` em todas, iguais aos hashes fixados no CI. No CI (Linux x86_64, Node 24.22.3 e o mesmo Chromium, 3 execuções) os quatro casos deram os mesmos hashes do macOS. Tabela completa e limitações em `docs/04-engineering/acceptance-tests.md`.
