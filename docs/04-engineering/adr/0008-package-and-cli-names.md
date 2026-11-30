# ADR-0008 — Nomes de pacote, CLI e scaffolder

- **Data:** 2026-11-30
- **Status:** ACEITO

## Contexto

O nome `vibe-engine` no npm pertence a outro projeto (verificado em 2026-11-30). A org `@vibe-engine` foi registrada pelo mantenedor em 2026-11-30.

## Decisão

| Coisa | Nome |
|---|---|
| Pacote que o jogo instala | `@vibe-engine/engine`, com subpaths: `/2d`, `/3d`, `/ui`, `/net`, `/save`, `/test`, `/audio`, `/workers`, `/math`, `/config` |
| Pacotes internos do monorepo | `@vibe-engine/<nome>` (`core`, `renderer-2d`, `physics-3d`, `cli`...). O jogo não importa estes diretamente. |
| Binário da CLI | `vibe` (vem com `@vibe-engine/engine`; roda via `pnpm vibe`/`npx vibe`) |
| Scaffolder | pacote `create-vibe-engine` → `npm create vibe-engine@latest` |

## Consequências

- Um só pacote público e versão única: o jogo não precisa alinhar versões de vários pacotes.
- `vibe` como binário pode colidir com outro CLI global chamado `vibe`; como é instalado por projeto e chamado via scripts/`npx`, o risco é baixo. Revisar se aparecer conflito real.
- Publicar `create-vibe-engine` assim que o scaffolder existir (#26), para não perder o nome.
