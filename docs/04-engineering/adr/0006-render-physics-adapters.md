# ADR-0006 — Renderer e física da primeira implementação

- **Data:** 2026-11-30
- **Status:** PROPOSTO, aguardando aprovação. Baseado nos spikes #5, #6, #7 (`spikes/`).
- **Decide:** quais libs os adapters `renderer-2d`, `renderer-3d`, `physics-2d` e `physics-3d` usam primeiro. As libs ficam **atrás de adapters**; o contrato público da engine não expõe nenhuma delas (ADR-0002).

## Proposta

| Adapter | Lib | Versão testada |
|---|---|---|
| renderer-2d | PixiJS | 8.23.0 |
| renderer-3d | Babylon.js (`@babylonjs/core` + `loaders`, imports profundos) | 9.38.0 |
| physics-2d | Rapier 2D, build **deterministic** | 0.21.0 |
| physics-3d | Rapier 3D, build **deterministic** | 0.21.0 |

## Evidência (medida em 2026-11-30, macOS arm64, Node 24.22, Chrome 158)

Cada spike tem `sim.ts` (simulação sem DOM), `headless.ts` (Node) e `main.ts` (browser). O mesmo roteiro de inputs roda 600 ticks a 60 Hz e o estado final vira um hash FNV-1a do JSON.

| | 2D | 3D |
|---|---|---|
| Cena | chão, plataforma, jogador (caixa), 4 moedas sensor | chão, jogador (cápsula), pilha de 10 caixas com contato |
| Headless no Node, sem DOM (`typeof window === 'undefined'`) | ok | ok |
| Render no browser | ok (Pixi, WebGL) | ok (Babylon, GLB carregado de `public/crate.glb`) |
| Hash Node, 3 execuções | `ba411ebd` ×3 | `745ddbc5` ×3 |
| Hash Chrome | `ba411ebd` | `745ddbc5` |
| Custo por tick (Node, após aquecimento) | ~7–19 µs | ~25–27 µs |
| JS do build (gzip) | 1,31 MB | 2,65 MB |
| Parte do Rapier (WASM em base64 no build `-compat`) | 3,25 MB de 3,46 MB minificado | 4,14 MB de 5,77 MB minificado |

**Determinismo:** mesmo estado bit a bit entre execuções e entre Node e Chrome na mesma máquina. Entre plataformas diferentes: o CI (GitHub Actions, Linux x86_64, Node 24) obteve **os mesmos hashes** `ba411ebd` e `745ddbc5` medidos em macOS arm64 (run 46472091645). Ou seja: mesmo estado bit a bit em macOS arm64 (Node e Chrome) e Linux x86_64 (Node). A build `deterministic` do Rapier tem praticamente o mesmo tamanho da padrão (12,2 MB × 12,1 MB descompactado no npm), então não há motivo para usar a não determinística.

## Riscos e pontos fracos

- **Tamanho:** o build `-compat` embute o WASM em base64 (+33%). Na implementação real, usar o pacote não-compat (WASM binário, carregado à parte, cacheável) e medir de novo. Meta inicial a validar: < 1 MB gzip para um jogo 2D simples.
- **Babylon é grande** mesmo com imports profundos (~1,6 MB minificado no chunk principal + materiais). Aceitável para 3D; o 2D não carrega Babylon.
- **Não comparamos alternativas** (three.js, Planck.js, PlayCanvas engine). A escolha é "funciona e atende ao contrato", não "a melhor medida". Trocar continua possível por causa dos adapters.
- O teste de determinismo usou um cenário curto (600 ticks). Cenários longos, muitos corpos e versões diferentes do Rapier podem divergir. Fixar a versão do Rapier no lockfile da engine e incluir a versão no manifest de replay.
- Empurrar corpos com `setLinvel` forçado a cada tick arremessa caixas leves (visto no 3D). É comportamento esperado de física, não bug, mas o character controller real deve usar o controller cinemático do Rapier.

## Consequências

- Fase 1 implementa os adapters com essas libs e mantém o teste de hash cruzado no CI.
- Replays e testes podem prometer reprodutibilidade **na mesma versão de engine + Rapier**, com evidência de CI por plataforma.
- `spikes/` é apagado depois que os adapters reais existirem.
