# ADR-0004 — Git-native com projetos programáveis

- **Data:** 2026-11-29
- **Status:** ACEITO (direção)
- **Decisão:** repositório local Git contém TypeScript, scenes/prefabs declarativos, tests, configs e manifests de assets; GitHub opcional, LFS para binários grandes. Agentes trabalham com worktrees/diffs e evidências ligadas a commit.
- **Observação:** scenes TS arbitrárias não precisam ter AST roundtrip; editor visual mutável é uma fase futura. Binários não viram TS; runtime data e logs não entram indiscriminadamente no Git.
