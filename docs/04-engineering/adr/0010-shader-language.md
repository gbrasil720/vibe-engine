# ADR-0010 — Linguagem de shader custom

- **Data:** 2026-11-30
- **Status:** Proposta (implementada como recomendado na #125; aceitar depois da verificação no browser).
- **Decide:** em que linguagem o jogo escreve shaders custom (filtro de sprite, pós-processamento, superfície 3D), onde o código fica e como o erro de compilação chega ao desenvolvedor. Fecha a decisão aberta 3 do `engine-feature-map.md`.

## Contexto

- Os renderers da primeira implementação (ADR-0006) são Pixi 8 (2D) e Babylon 9 (3D). Os dois rodam hoje em **WebGL2**, que compila **GLSL ES 3.0**, e têm caminho WebGPU, que usa **WGSL**.
- Somos Web-first (ADR-0003). WebGL2 está em todo navegador atual; WebGPU ainda não está em todo lugar (Linux e alguns móveis).
- O shader é só visual: a simulação headless nunca compila nada. O que precisa ser testável em headless são os **uniforms**, que vêm do estado.

## Opções

| | GLSL ES 3.0 | WGSL-first | Nós em TS (estilo TSL) |
|---|---|---|---|
| Roda hoje nos dois renderers | sim (WebGL2) | só no caminho WebGPU; Pixi e Babylon ainda preferem WebGL | precisaria de um compilador nosso para GLSL e WGSL |
| Material para aprender e exemplos (Shadertoy, livros, LLMs) | muito | pouco, crescendo | quase nenhum, API nossa |
| Custo para a engine | prelúdio por alvo + compilar o log | idem, e forçar WebGPU (perde navegadores) | alto: linguagem, tipos, dois backends |
| Porta para WebGPU | tradução depois (o Babylon já converte GLSL → WGSL; o Pixi não) | nativa | nativa |
| Erros com linha | log da GPU, mapeado por nós | idem | erros do TS, mas o shader gerado ainda pode falhar |

## Recomendação

**GLSL ES 3.0 agora**, com um contrato pequeno de entradas e saídas que não depende da lib:

- O jogo escreve só o corpo: `void main() { ... finalColor = ...; }`. A engine põe `#version 300 es`, a precisão, as entradas do alvo e **declara os uniforms** a partir do `t.*` da definição. Assim o mesmo filtro roda no Pixi (2D) e no Babylon (pós-processamento 3D) sem mudar uma linha.
- Contrato de filtro: `uTexture`, `vUv`, `vArea` (0..1 na área do efeito), `uTexel`, `uScreen`, `time`, `areaToUv()`; no 2D também `worldToScreen()` e `worldScale()`. Contrato de superfície: `vUv`, `vNormal`, `vPosition`, `uColor`, `uTexture`, `uLightDir`, `uLightColor`, `uAmbient`, `uCameraPos`, `time`.
- **A porta para WGSL fica aberta** porque o jogo nunca vê o nome que a lib usa (`textureSampler`, `vTextureCoord`): trocar de backend é trocar o prelúdio e traduzir o corpo. Quando o WebGPU for o padrão nos renderers, um ADR novo decide se aceita `fragmentWgsl` ao lado ou se traduz.

Nós em TS ficam descartados por agora: custo alto e nenhum ganho para o primeiro vertical slice.

## Onde o código fica

`src/**/*.shader.ts` com `export default defineShader('water', { kind?, fragment, vertex?, uniforms, padding? })` e o GLSL **dentro do arquivo**, num template literal. A CLI descobre o sufixo como os outros, e o browser recebe pelo `import.meta.glob`.

A issue sugeria `assets/shaders/*.glsl` referenciado por id. Ficou no `.ts` porque:

- um arquivo só tem os uniforms tipados e o código que os usa, sem dois ids para manter em sincronia;
- carrega igual no Node (CLI, testes) e no browser, sem loader de texto;
- o erro de compilação ainda aponta o arquivo e a linha certos: a engine acha o template literal no texto do arquivo (`shaderSourceLine`; o browser recebe o texto com `?raw`).

Limite: código montado por concatenação ou com `${}` não é achado no arquivo. Aí o erro diz `arquivo: shader line N` (linha dentro do código do shader).

## Erros de compilação

Pixi e Babylon somam linhas próprias ao código e não devolvem o log de forma útil. O renderer compila **antes**, direto no contexto WebGL2 (`compileGlsl`), só para ler o log, e troca `ERROR: 0:14:` por `src/fx/water.shader.ts:7:`. Os shaders do projeto são compilados ao abrir o jogo; os presets, no primeiro uso. `mapShaderLog` é puro e testado headless; `vibe check` não compila (não há GPU no Node), mas confere ids, tipo do shader e uniforms de cada componente.

## Consequências

- `vibe check` acusa `shader-missing` (id inexistente, com sugestão) e `shader-invalid` (mesh num sprite, uniform não declarado ou do tipo errado).
- O Pixi passa a iniciar com `preference: 'webgl'` (os filtros têm só o programa GL).
- Shaders de superfície não recebem sombra (a malha ainda projeta). `shockwave` é só 2D (usa `worldToScreen`).
- Trocar para WebGPU exige reescrever os presets em WGSL ou traduzir; o contrato e os uniforms continuam.
