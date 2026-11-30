# Spikes (descartáveis)

Protótipos para decidir renderer e física (issues #5, #6, #7). **Não são a engine** e não seguem as convenções de `packages/`. Serão apagados quando o ADR correspondente for escrito.

- `2d/`: PixiJS + Rapier 2D (build deterministic)
- `3d/`: Babylon.js + Rapier 3D (build deterministic)

Cada spike tem a mesma forma: `src/sim.ts` (simulação sem DOM), `src/headless.ts` (roda no Node e imprime hash do estado) e `src/main.ts` (render no browser com a mesma simulação).
