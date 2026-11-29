# Product Vision & PRD — v0.2

**Visão confirmada:** engine open source 100% code-first e AI-native, programada e utilizada em TypeScript, capaz de criar jogos 2D, 3D, multiplayer e exportar Web sem abrir editor visual. Studio desktop com UX semelhante a VS Code permanece no roadmap, mas a primeira interface pode ser preview/browser localhost. Integração com backend e multiplayer prontos como diferencial. O **Agent Runtime** é o investimento principal.

## Público e proposta

Desenvolvedores TypeScript/web que desejam criar jogos, indies e criadores que usam agentes, pequenas equipes multiplayer e makers que precisam de servidor, matchmaking e ferramentas de observabilidade. Não assumir que equipes Unity/Godot necessariamente migrariam; validar com game devs reais.

**Promessa:** agente humano/IA escreve o jogo, executa, observa estado + screenshot, simula controles, encontra bugs, corrige, testa e compila; arquivos Git são fonte da verdade. Projeto não depende de infraestrutura proprietária.

## User journey: ideia até build

1. `engine create my-game --template 3d-arena` cria projeto, assets placeholders e testes.
2. `engine dev` levanta o jogo e preview em navegador.
3. Claude Code/Codex/IA integrada escreve código TS, cenas declarativas, componentes e scripts.
4. CLI/MCP permite `play/pause/step`, inputs, screenshots, estado ECS, eventos, logs e performance.
5. Agente usa harness de testes e traces, diagnostica divergências e reitera com limite de tentativas.
6. Usuário inspeciona diff Git, critérios e artefatos antes de aceitar/commitar.
7. `engine build --target web` gera cliente estático; `--target server` gera servidor headless separado.
8. Deploy em qualquer hospedagem compatível ou Game Cloud opcional, quando existir.

## Requisitos MVP com evidências verificáveis

| ID | Requisito | Critério demonstrável |
|---|---|---|
| R01 | Cena TS code-first | Criar scene/prefab/systems sem UI de editor |
| R02 | Runtime 2D | Render sprites, input, câmera, física e collision |
| R03 | Runtime 3D | Render GLB, transform, lights, câmera, física 3D |
| R04 | CLI | create/dev/run/headless/test/build Web funcionais |
| R05 | Browser preview | Exibir jogo, logs, errors e reload |
| R06 | MCP | Tools tipadas para sessão, inspeção, testes e build |
| R07 | Observabilidade | State, events, traces, FPS/tick e screenshot |
| R08 | Playtest | Clock control, inputs, asserts, replay e relatório |
| R09 | Build | Dist Web HTML/JS/WASM/assets + manifest |
| R10 | Multiplayer vertical slice | Server Node, 2 clients, sync, prediction/reconciliation e simulação de rede |
| R11 | Git | Mudanças revisáveis, builds associados a commit |

## Requisitos não funcionais

- **No Editor Dependency:** runtime, build e test independentes de Electron e UI.
- **Reproducibility:** seed, fixed timestep, input trace e versionamento.
- **Security:** restrição de tools, sandbox/processos para código não confiável, nenhuma credencial no bundle.
- **DX:** stack traces acionáveis, API TS consistente, observability sem screenshots como única evidência.
- **Multi-platform:** Web primeira exportação; runtime Node no servidor; desktop/mobile só posteriormente.
- **Multiplayer:** interface comum com profiles por gênero; não prometer netcode universal perfeito.

## O que fica no roadmap, não no primeiro MVP

Editor visual completo, gizmos, drag-and-drop de entidades, Inspector mutável, shader/animation editors, Electron com Monaco, Game Cloud comercial, marketplace, amigos/chat/parties, MMO em escala, suporte AAA, build mobile e consoles. **Esses itens não foram descartados.**

## Monetização (hipótese, não decisão)

Engine/CLI/MCP local open source e exportação própria; Pro para agentes hospedados, automações e testes cloud; Game Cloud por uso para deploy, auth, saves, DB, social e servidores. Nenhum preço ou licença final aprovado.

## Métricas a medir com usuários

Tempo para criar jogo jogável 2D/3D; proporção de tarefas que agente conclui sem editor manual; porcentagem de testes reprodutíveis; tempo de diagnosticar bug; estabilidade do multiplayer e eficiência de builds; quantos usuários conseguem publicar sem precisar configurar infraestrutura manualmente.
