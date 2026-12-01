# ADR-0005 — Toolchain mínimo

- **Data:** 2026-11-30
- **Status:** ACEITO para a Fase 0; revisar ao fim dos spikes 2D/3D (#5, #6)
- **Issue:** #1

## Contexto

Precisamos começar o Core sem congelar escolhas que só os spikes podem validar. Critério: menor número de ferramentas que entregue typecheck, testes e execução headless de TypeScript.

## Decisão

| Item | Escolha | Por quê | Alternativas |
|---|---|---|---|
| Runtime | Node ≥ 24 | Executa `.ts` nativamente (type stripping), sem build para dev e testes | Bun (menos alinhado ao alvo server Node), Deno |
| Linguagem | TypeScript 7 (`tsc --noEmit`) | TS só faz typecheck; Node executa | — |
| Restrição de sintaxe | `erasableSyntaxOnly` | Obrigatório para type stripping: sem `enum`, `namespace`, parameter properties | Transpilar com tsx/esbuild |
| Package manager | pnpm workspaces | Monorepo sem ferramenta extra | npm/yarn workspaces |
| Orquestração | nenhuma por enquanto | `pnpm -r` basta com poucos pacotes | Turborepo, quando houver build com cache |
| Testes | `node:test` + `node:assert` | Zero dependência, roda `.ts` direto | Vitest, se precisarmos de browser mode/snapshots |
| Lint | Biome (`pnpm lint`, só linter, formatter desligado) + `tsc` strict | Um binário, sem plugins; regras recomendadas menos as que brigam com o estilo do repo (ver `biome.json`) | Regra de fronteira client/server ainda não existe; ESLint se precisarmos de regra custom |
| Bundler client Web | Vite (proposto) | Decidir no spike 2D/3D e em #29 | esbuild direto |
| Bundle server | esbuild (proposto) | Decidir em Fase 4 | — |

## Convenções

- Pacotes publicam a fonte: `"exports": { ".": "./src/index.ts" }`. Sem passo de build até precisarmos publicar no npm.
- Imports relativos usam extensão `.ts`.
- Testes ficam em `packages/<pkg>/test/*.test.ts`; `pnpm check` = typecheck + lint + testes. CI roda o mesmo.

## Consequências

- Dev e CI sem bundler; o primeiro bundler entra com o browser preview.
- Publicar pacotes no npm exigirá um passo de emissão de JS + `.d.ts` (fora do escopo agora).
- Se o type stripping limitar algo relevante (decorators, enums), revisar este ADR.
