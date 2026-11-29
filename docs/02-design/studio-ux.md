# Studio UX e DX — Preview & Agent Workbench

**Direção visual aprovada:** quase monocromático, muito simples e espaçado, ícones de linha, símbolo discreto de camadas empilhadas. Nada de neon e dashboards gamer. A imagem `assets/referencia-aprovada-layout.jpg` e as três telas individuais são referências de aparência e hierarquia, **não** requisitos de que um Inspector visual esteja implementado no MVP.

## Princípio

> Código e agentes constroem o jogo; interface mostra o jogo em execução, os resultados dos testes, o estado do runtime e os diagnósticos. A aplicação desktop é opcional na primeira fase; navegador local é suficiente.

## Layout sugerido

- **Topbar:** projeto, branch, engine/runtime, Play, Pause, Step, Test, Build e Publish (este último somente quando implantado).
- **Activity Bar estreita:** Explorer, Search, Git, Runs, Network, Cloud, Settings.
- **Explorer:** árvore do filesystem, scenes `.ts`, prefabs, assets e scripts. O código é a fonte da verdade.
- **Centro com abas:** Game Preview (2D/3D), Code, Test Results, Replay Timeline, Multiplayer Lab, Build Inspector.
- **Painel direito:** AI Chat/Agent Run e, quando solicitado, Hierarchy/Entity Inspector *read-only*.
- **Painel inferior:** Console, Problems, Terminal, Runtime Events, Network, Profiler, Build Output.
- **Statusbar:** FPS/frameMs, tick, runtime session, branch, build ID, warnings/errors.

## Seis telas para protótipos individuais futuros

1. Game Preview: viewport principal, Play/Pause/Step/Reset, câmera, console.
2. Code + Game: cena ao lado do TypeScript, hot reload, erros vinculados ao código.
3. Agent Run: plano, progresso por tool call, diffs, arquivos, assertions, screenshots, retry/stop/review.
4. AI Playtesting: timeline de input, frames, estados e screenshot comparison.
5. Multiplayer Lab: 2 a N clientes, servidor headless, ping/jitter/loss/sync drift e logs.
6. Build & Git: build Web + servidor, warnings, artifact size, commit SHA e rollback.

## Paleta/typography (proposta visual)

`#111111` base, `#1C1C1C` surface, `#292929` elevated, `#8E8E8E` muted, `#E8E8E8` primary, `#FFFFFF` branco. Gaps 4/8/12/16/24px, bordas discretas, mono para código, jogo livre para ser colorido. Ícone minimalista de camadas; **“Studio” é nome temporário**.

## Experiência do agente

Toda execução mostra goal, ID, tools chamadas, logs, screenshots, testes e resultado. A UI distingue arquivos modificados de alterações já commitadas e nunca considera sucesso baseado apenas no texto do agente. Dev pode interromper run, revisar diff, reverter via Git e autorizar deploy ou instalação de dependências. CLI/MCP seguem oferecendo todas essas capacidades sem abrir a UI.

## Onboarding

`engine create` → `engine dev` → preview local. Templates garantem exemplo minimamente jogável. Conta, API key e Game Cloud são opcionais. O Studio desktop futuramente encapsula as mesmas APIs e trata instalação de runtime/atualizações por projeto.
